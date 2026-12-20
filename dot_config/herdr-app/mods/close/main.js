// Alt+e (keys.json), and Alt+q through mods/close-space: close the focused tab
// or space, but only when nothing is lost. Herdr's twin of tmux's
// tmux-pane-close and tmux-session-close. It keeps the tab or space open, with
// a toast saying why, while in it:
//   - an agent is working or waiting for you;
//   - an agent's prompt holds an unsent draft;
//   - an nvim or vim is suspended (Ctrl+Z), or is still open after one polite
//     :qa, which unsaved changes refuse.
// For a draft, clicking the toast closes it anyway. Idle agents and shells
// just close.
//
// An invisible popup: a key can only open a mod (`<mod>.<command>` reaches
// shown copies only), and the copy closes itself when done. Pressing the key
// again while it checks closes it too, which stops the check.

import { View, div } from "gpui-kit";
import { focused, spaces, panes, agents, terminals, terminalRows, exec, readTextFile, home, run, notify, props, closeOverlay, checking } from "herdr";

// Swallows a held key: closing a tab shows the next one, so key repeat would
// walk along the tab bar closing idle shells. tmux had the same 1 s debounce.
let last = 0;

// The machine a terminal lives on: its address prefix (legion/t4), or null here.
const machineOf = (address) => (address.includes("/") ? address.slice(0, address.indexOf("/")) : null);

// Terminals holding an nvim or vim, foreground or suspended, found by process
// tree as tmux did, on each terminal's machine. This Mac's copy of
// tmux-editor-panes runs there as text, so a machine that hasn't applied its
// newer -r yet still gets it.
async function editors(list) {
  const found = [];
  const script = await readTextFile(`${home()}/.local/bin/tmux-editor-panes`);
  const byMachine = Map.groupBy(list, (t) => machineOf(t.address));
  for (const [machine, ts] of byMachine) {
    const pairs = ts.flatMap((t, i) => [String(i), String(t.pid)]);
    const r = await exec("bash", ["-c", script, "tmux-editor-panes", "-r", ...pairs], { on: machine, timeout: 10000 });
    if (r.code !== 0) throw new Error(`tmux-editor-panes failed on ${machine ?? "this computer"}: ${r.stderr.trim() || `exit ${r.code}`}`);
    for (const line of r.stdout.split("\n").filter(Boolean)) {
      const [i, suspended] = line.split("\t");
      found.push({ term: ts[Number(i)], suspended: suspended === "1" });
    }
  }
  return found;
}

// Whether an agent's prompt holds an unsent draft: text on the last line that
// starts with Claude Code's `❯` + no-break space (sent messages have a plain
// space) or Codex's `› `, or on the lines below it up to the box's ─ rule or a
// blank line. Herdr gives no text styles, so the dim placeholder and prompt
// suggestions read as text too; they leave the cursor at the start of the
// input, while typing leaves it after the text. The cursor comes from a
// selection started there, cleared again at once. When it can't tell, it says
// draft.
async function hasDraft(term, cx) {
  const address = term.address;
  let cursor;
  try {
    run("terminal.select", { terminal: address });
    // The selection reaches terminals() a moment later.
    for (let i = 0; i < 10 && !cursor; i++) {
      await cx.sleep(100);
      cursor = terminals().find((t) => t.address === address)?.selection?.end;
    }
  } finally {
    run("terminal.clear_selection", { terminal: address });
  }
  const total = terminalRows(address, 0, 0)?.total;
  if (!cursor || total == null) return true;
  const from = Math.max(0, total - term.rows);
  const rows = [];
  for (let at = from; at < total; at += 128) rows.push(...(terminalRows(address, at, Math.min(128, total - at))?.rows ?? []));
  const lines = rows.map((r) => r.cells.map((c) => c.text || " ").join(""));
  const at = lines.findLastIndex((l) => /^(?:\u276F\u00A0|\u203A )/.test(l));
  if (at < 0) return false;
  let text = lines[at].slice(2);
  for (const l of lines.slice(at + 1)) {
    if (/^(?:\u2500|\s*$)/.test(l)) break;
    text += l;
  }
  return /\S/.test(text) && !(cursor.row === from + at && cursor.col === 2);
}

// Why the tab or space must stay open, or null: { why, tab (where), force
// (a click on the toast may close anyway: only where the check may be wrong;
// cmd-w closes regardless) }.
async function blocker(scope, id, cx) {
  const tabs = scope === "tab" ? spaces().flatMap((s) => s.tabs).filter((t) => t.id === id) : spaces().find((s) => s.id === id)?.tabs ?? [];
  const tabName = (tab) => tabs.find((t) => t.id === tab)?.name;
  const where = (tab) => (scope === "space" ? ` in tab ${tabName(tab)}` : "");
  const mine = (tab) => tabs.some((t) => t.id === tab);

  for (const a of agents()) {
    if (!mine(a.tab)) continue;
    if (a.status === "working") return { why: `${a.program.name} is working${where(a.tab)}`, tab: a.tab };
    if (a.status === "blocked") return { why: `${a.program.name} is waiting for you${where(a.tab)}`, tab: a.tab };
  }

  const all = terminals();
  const list = panes()
    .filter((p) => p.terminal && mine(p.tab))
    .map((p) => ({ ...all.find((t) => t.address === p.terminal), tab: p.tab }))
    .filter((t) => t.address && t.pid);
  for (const t of list) {
    if (t.program?.agent && (await hasDraft(t, cx))) return { why: `unsent draft in ${t.program.name}'s prompt${where(t.tab)}`, tab: t.tab, force: true };
  }

  let open = await editors(list);
  const suspended = open.find((e) => e.suspended);
  if (suspended) return { why: `nvim is suspended${where(suspended.term.tab)}: fg, then quit it`, tab: suspended.term.tab };
  if (!open.length) return null;
  // One :qa each, never twice, as in tmux: with unsaved changes nvim asks
  // (`confirm`) and stays, and a second :qa would answer that dialog. Escape
  // first, then a pause, or nvim reads Escape and ":" as one Alt+: key.
  const fg = open.filter((e) => /^n?vim$/.test(e.term.foreground?.name ?? ""));
  for (const { term } of fg) run("terminal.send_key", { keys: "escape", terminal: term.address });
  if (fg.length) await cx.sleep(100);
  for (const { term } of fg) for (const keys of [":", "q", "a", "enter"]) run("terminal.send_key", { keys, terminal: term.address });
  for (let i = 0; i < 6 && open.length; i++) {
    await cx.sleep(250);
    open = await editors(list);
  }
  return open.length ? { why: `unsaved changes in nvim${where(open[0].term.tab)}`, tab: open[0].term.tab } : null;
}

export default class Close extends View {
  init(_props, cx) {
    if (checking()) return;
    const overlay = props().overlay;
    const scope = props().scope === "space" ? "space" : "tab";
    const id = props().id ?? focused()?.[scope]; // props().id: a given one, as a test passes
    if (!id || Date.now() - last < 1000) return closeOverlay(overlay);
    last = Date.now();
    const what = `${scope === "tab" ? "Tab" : "Space"} kept open`;
    const close = { name: `${scope}.close`, args: { id, confirmed: true } };
    const keep = (body, level, force) =>
      notify({ title: force ? `${what} (click closes it)` : what, body, level, action: force ? close : undefined });
    cx.spawn(async (cx) => {
      try {
        const b = await blocker(scope, id, cx);
        if (!b) return run(close.name, close.args);
        // Show the tab that holds it up, as tmux did, if the space is shown.
        if (scope === "space" && spaces().find((s) => s.id === id)?.active) run("tab.select", { id: b.tab });
        keep(b.why, "warning", b.force);
      } catch (e) {
        keep(`couldn't check it: ${e?.message ?? e}`, "error", true);
      } finally {
        closeOverlay(overlay);
      }
    });
  }

  render() {
    return div();
  }
}
