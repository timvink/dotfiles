// Alt+f (keys.json): projects, Herdr's twin of tmux-sessionizer
// (~/.local/bin/tmux-sessionizer). Open spaces come first, then every project
// folder on every machine Herdr can reach (PLACES) that no space there has
// open, the current space's machine first. Typing narrows both, fzf-style, and
// spaces stay above projects. Each row says where it lives, with the sidebar's
// icons and words (server + name, monitor + "This computer"), and the header
// says what Enter does to the selected row. Enter switches to a space, or
// opens the project as a new space on its machine: the agent in tab 1 (shown)
// and a shell in tab 2. Esc leaves.
//
// Alt+n (keys.json's mod:projects section), or a click on the last row, makes
// ~/workspace/<typed name> and opens it; Enter never does, so a typo can't make
// a project. It goes to the current space's machine; Tab and Shift+Tab move it
// to the next or previous machine, shown on that row.
//
// Alt+y (keys.json too) copies the highlighted row's folder instead of opening
// it: a project's path, or a space's folder as openSpace sees it (its first
// terminal's live folder, else where it was made), as tmux-sessionizer copies
// a session's start dir. A path on another machine
// is that machine's.
//
// A machine Herdr can't reach (the Legion asleep) keeps its projects here,
// remembered from the last time it answered, marked asleep. Opening one, or
// alt-n there, first runs ~/.local/bin/herdr-wake, which wakes and reconnects
// it; the popup stays open meanwhile, and Esc stops waiting.

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, InputState, Input, ScrollHandle } from "gpui-base";
import { spaces, panes, machines, run, exec, theme, props, closeOverlay, notify, nextCommand } from "herdr";

// Tab 1 launches Codex via co from my shell (dot_bash_aliases.tmpl).
// Herdr runs argv in the interactive shell, which stays open after it exits.
const ROW = 32;

// Where each machine keeps projects ("" is this computer): a folder, or every
// folder in one ("dir/*"). The chezmoi source comes first so it keeps that
// name where it is also a workspace folder (the Legion's ~/workspace/dotfiles).
const COMMON = ["~/.local/share/chezmoi", "~/workspace/*"];
const PLACES = { homelab: [...COMMON, "/media/storage/private/timvink-homelab"] };

// Prints "path<TAB>resolved path" for each folder the entries name, on the
// machine it runs on; a missing one is skipped.
const LIST = `for e; do
  case $e in "~"*) e=$HOME\${e#"~"};; esac
  case $e in
    */\\*) for d in "\${e%/\\*}"/*/; do [ -d "$d" ] && d=\${d%/} && printf '%s\\t%s\\n' "$d" "$(cd "$d" && pwd -P)"; done;;
    *) [ -d "$e" ] && printf '%s\\t%s\\n' "$e" "$(cd "$e" && pwd -P)";;
  esac
done`;

const nameOf = (dir) => dir.slice(dir.lastIndexOf("/") + 1);
const plain = (name) => name && !name.includes("/") && name !== "." && name !== "..";
const on = (machine) => (machine ? { on: machine } : {});
const label = (machine) => machine ?? "this computer";
const layoutOf = (machine) => machines().find((m) => m.name === machine)?.layout;
const asleep = (machine) => Boolean(machine) && layoutOf(machine) === "unavailable";

// fzf-style: null unless q's letters appear in s in order; higher for runs of
// consecutive letters and for word starts, then for shorter names.
function score(q, s) {
  s = s.toLowerCase();
  let at = 0, total = 0, streak = 0;
  for (const ch of q) {
    const i = s.indexOf(ch, at);
    if (i < 0) return null;
    streak = i === at ? streak + 1 : 0;
    total += 1 + 2 * streak + (i === 0 || " -_./".includes(s[i - 1]) ? 3 : 0);
    at = i + 1;
  }
  return total - s.length / 1000;
}

// One machine's project folders, by name, each listed once.
async function projectDirs(machine) {
  const out = await exec("sh", ["-c", LIST, "sh", ...(PLACES[machine ?? ""] ?? COMMON)], { ...on(machine), timeout: 10000 });
  const seen = new Set();
  const dirs = [];
  for (const line of out.stdout.split("\n")) {
    const [path, real] = line.split("\t");
    if (!path || seen.has(real)) continue;
    seen.add(real);
    dirs.push({ machine, path, real });
  }
  return dirs.sort((a, b) => nameOf(a.path).localeCompare(nameOf(b.path)));
}

// Where space s's first terminal is now, among panes ps.
const live = (s, ps) => ps.find((p) => p.cwd && s.tabs.some((t) => t.id === p.tab))?.cwd;

// The space on d's machine that has d open: where it is now (its first
// terminal's live folder, else where it was made, as the sidebar has it) is d
// or below it, else it is called after d (a space nobody named is called after
// its first terminal's repo or folder).
function openSpace(d, sp, ps) {
  const here = sp.filter((s) => (s.machine ?? null) === d.machine);
  const inside = (f) => f && [d.path, d.real].some((p) => f === p || f.startsWith(`${p}/`));
  return here.find((s) => inside(live(s, ps) || s.folder)) ?? here.find((s) => s.name === nameOf(d.path));
}

// tmux-sessionizer's open_project: switch if a space there has dir open, else
// a new space in dir on machine with the agent in tab 1 (shown) and a shell in
// tab 2. Through `herdr-app do`, which prints the new space's id: spaces()
// lists it only later.
async function open(dir, machine) {
  const s = openSpace({ machine, path: dir, real: dir }, spaces(), panes());
  if (s) return run("space.select", { id: s.id });
  const made = await exec("herdr-app", ["do", "space.new", JSON.stringify({ folder: dir, argv: ["co"], ...(machine ? { machine } : {}) })]);
  const { space, error } = JSON.parse(made.stdout || "{}");
  if (!space) return notify({ title: `Can't open ${nameOf(dir)} on ${label(machine)}`, body: error ?? made.stderr, level: "error" });
  await exec("herdr-app", ["do", "tab.new", JSON.stringify({ space, folder: dir, focus: false })]);
}

export default class Projects extends View {
  init(_props, cx) {
    this.query = "";
    this.at = 0;
    this.dirs = {}; // machine ("" here) -> its project folders
    this.list = ScrollHandle.new();
    this.handle = cx.focus_handle();
    this.input = InputState.new({ placeholder: "Switch to a space or open a project…" });
    this.input.on("change", (_e, cx) => {
      this.query = this.input.value().trim();
      this.at = 0;
      cx.notify();
    });
    this.input.on("submit", (_e, cx) => this.go(this.rows()[this.at], cx));
    this.input.focus();
    cx.timer.after(600, () => this.input.focus());
    // Where alt-n makes a project: the current space's machine, as Herdr's own
    // keys make a space there.
    const here = spaces().find((s) => s.active)?.machine ?? null;
    this.target = this.targets().includes(here) ? here : null;
    for (const m of this.targets()) this.load(m, cx);
    cx.spawn(async (cx) => {
      for (;;) {
        const c = await nextCommand();
        if (c === "new") this.go(this.newRow(), cx);
        else if (c === "copy") this.copy(this.rows()[this.at], cx);
      }
    });
  }

  // This computer, then every machine Herdr has or can't reach now.
  targets() {
    return [null, ...machines().filter((m) => m.name && m.layout !== "loading").map((m) => m.name)];
  }

  // The last list at once, then a fresh one unless the machine is asleep.
  load(machine, cx) {
    const key = `dirs:${machine ?? ""}`;
    try { this.dirs[machine ?? ""] = JSON.parse(localStorage.getItem(key) ?? "[]"); } catch {}
    if (asleep(machine)) return;
    cx.spawn(async (cx) => {
      try {
        const dirs = await projectDirs(machine);
        this.dirs[machine ?? ""] = dirs;
        localStorage.setItem(key, JSON.stringify(dirs));
      } catch {}
      cx.notify();
    });
  }

  // Wakes machine if Herdr can't reach it, and waits until Herdr has its
  // spaces again: space.new fails until then.
  async awake(machine, cx) {
    if (!asleep(machine)) return;
    this.waking = machine;
    cx.notify();
    const r = await exec("sh", ["-c", '"$HOME/.local/bin/herdr-wake" "$1"', "sh", machine], { timeout: 180000 });
    if (r.code !== 0) throw new Error(r.stderr.trim().split("\n").pop() || `herdr-wake exited with ${r.code}`);
    for (let i = 0; i < 60 && layoutOf(machine) !== "ready"; i++) await new Promise((done) => cx.timer.after(500, done));
    if (layoutOf(machine) !== "ready") throw new Error(`${machine} woke, but Herdr doesn't have its spaces yet`);
  }

  newRow() {
    return plain(this.query) ? { kind: "new", name: this.query } : null;
  }

  rows() {
    const q = this.query.toLowerCase();
    const sp = spaces();
    const ps = panes();
    // Projects on the current space's machine first, then by machine.
    const here = sp.find((s) => s.active)?.machine ?? null;
    const order = [here, ...this.targets().filter((m) => m !== here)];
    const dirs = order.flatMap((m) => (this.dirs[m ?? ""] ?? []).filter((d) => !openSpace(d, sp, ps)));
    const rank = (items, name) =>
      q ? items.map((x) => [x, score(q, name(x))]).filter(([, n]) => n !== null).sort((a, b) => b[1] - a[1]).map(([x]) => x) : items;
    return [
      ...rank(sp, (s) => s.name).map((s) => ({ kind: "space", s })),
      ...rank(dirs, (d) => nameOf(d.path)).map((d) => ({ kind: "dir", d })),
    ];
  }

  step(by) {
    const all = this.targets();
    this.target = all[(all.indexOf(this.target) + by + all.length) % all.length];
  }

  go(r, cx) {
    if (!r) return;
    if (r.kind === "space") {
      closeOverlay(props().overlay);
      return run("space.select", { id: r.s.id });
    }
    if (this.waking) return;
    // The popup stays until open() is done: closing it cancels this task.
    cx.spawn(async (cx) => {
      const m = r.kind === "dir" ? r.d.machine : this.target;
      try {
        await this.awake(m, cx);
      } catch (e) {
        notify({ title: `Can't wake ${m}`, body: String(e?.message ?? e), level: "error" });
        return closeOverlay(props().overlay);
      }
      try {
        if (r.kind === "dir") return await open(r.d.path, m);
        const made = await exec("sh", ["-c", 'mkdir -p "$HOME/workspace/$1" && cd "$HOME/workspace/$1" && pwd', "sh", r.name], on(m));
        if (made.code !== 0) return notify({ title: `Can't make ${r.name} on ${label(m)}`, body: made.stderr.trim(), level: "error" });
        await open(made.stdout.trim(), m);
      } finally {
        closeOverlay(props().overlay);
      }
    });
  }

  copy(r, cx) {
    const path = r?.kind === "dir" ? r.d.path : r && (live(r.s, panes()) || r.s.folder);
    if (!path) return;
    cx.write_to_clipboard(path);
    notify({ title: "Copied", body: path });
    closeOverlay(props().overlay);
  }

  // Where a row lives: a machine's name, null for this computer.
  where(t, machine) {
    return h_flex().w(116).flex_none().gap(6).items_center().text_size(11).text_color(machine ? t.foreground : t.muted)
      .child(svg(`mods/workspace-chrome/${machine ? "server" : "monitor"}.svg`).size(12).flex_none().text_color(t.dim))
      .child(div().truncate().child(machine ?? "This computer"))
      .when(asleep(machine), (el) => el.child(div().flex_none().text_color(t.dim).child("asleep")));
  }

  enter(r, multi) {
    if (this.waking) return `waking ${this.waking}…`;
    if (r?.kind === "space") return "↵ switch";
    if (r && asleep(r.d.machine)) return `↵ wake ${r.d.machine} and open`;
    return multi && r ? `↵ open on ${label(r.d.machine)}` : "↵ open";
  }

  glyph(t, st) {
    if (st === "working") return svg("mods/workspace-chrome/spinner.svg").size(12).flex_none().text_color(t.working).spin(900);
    return div().w(12).flex_none().text_color(t[st] ?? t.dim).child(st === "idle" ? "○" : st ? "●" : "·");
  }

  render() {
    const t = theme();
    const rows = this.rows();
    const fresh = this.newRow();
    this.at = Math.min(this.at, Math.max(0, rows.length - 1));
    const multi = this.targets().length > 1;
    const at = (el, machine) => el.when(multi, (el) => el.child(this.where(t, machine)));

    const row = (r, i) => {
      const el = h_flex().id(`pj-${i}`).flex_none().mx(4).px(10).h(ROW).rounded(7).gap(10).items_center().cursor_pointer()
        .when(i === this.at, (el) => el.bg(t.hover))
        .hover((s) => s.bg(t.hover))
        .on_click((_e, cx) => this.go(r, cx));
      if (r.kind === "space")
        return at(el
          .child(this.glyph(t, r.s.status))
          .child(div().flex_1().truncate().text_color(t.foreground).when(r.s.active, (d) => d.font_semibold()).child(r.s.name))
          .child(div().max_w(160).truncate().text_size(11).text_color(t.dim).child(r.s.branch ?? "")), r.s.machine);
      if (r.kind === "dir")
        return at(el
          .child(svg("mods/files/folder.svg").size(12).flex_none().text_color(t.dim))
          .child(div().flex_1().truncate().text_color(t.muted).child(nameOf(r.d.path))), r.d.machine);
      return at(el
        .child(div().w(12).flex_none().text_color(t.muted).child("+"))
        .child(div().flex_1().truncate().text_color(t.muted).child(`new project ~/workspace/${r.name}`))
        .child(div().text_size(11).text_color(t.dim).child(multi ? "alt-n   ⇥ machine" : "alt-n")), this.target);
    };

    return v_flex()
      .id("projects")
      .track_focus(this.handle)
      .w_full()
      .min_h(0)
      .p(18)
      .gap(10)
      .bg(t.popover)
      .text_size(13)
      .on_key_down((e, cx) => {
        const k = e.keystroke;
        if (k === "escape") return closeOverlay(props().overlay);
        if (k === "tab" || k === "shift-tab") {
          this.step(k === "tab" ? 1 : -1);
          cx.stop_propagation();
          return cx.notify();
        }
        if (!rows.length) return;
        if (["down", "ctrl-n", "ctrl-j"].includes(k)) this.at = (this.at + 1) % rows.length;
        else if (["up", "ctrl-p", "ctrl-k"].includes(k)) this.at = (this.at + rows.length - 1) % rows.length;
        else return;
        this.list.scroll_to_item(this.at);
        cx.stop_propagation();
        cx.notify();
      })
      .child(h_flex().items_center().child(div().flex_1().text_size(15).font_semibold().text_color(t.foreground).child("Projects")).child(div().text_size(11).text_color(t.dim).child(`${this.enter(rows[this.at], multi)}   alt-y copy path   alt-n new project   esc close`)))
      .child(
        h_flex().h(36).flex_none().px(10).gap(8).items_center().rounded(9).border_1().border_color(t.accent).bg(t.background)
          .child(svg("mods/workspace-chrome/search.svg").size(15).text_color(t.dim))
          .child(Input.new(this.input).flex_1().h_full().text_size(12.8).text_color(t.foreground)),
      )
      .child(v_flex().id("pj-list").h(Math.min(11 * ROW, rows.length * ROW)).min_h(0).mb(6).overflow_y_scrollbar().track_scroll(this.list).children(rows.map(row)))
      .when(Boolean(fresh), (el) => el.child(row(fresh, rows.length)));
  }
}
