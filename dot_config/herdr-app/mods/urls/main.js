// Alt+u (keys.json): open or copy a URL the focused terminal shows, or a server
// it runs. Herdr's twin of tmux's prefix+u (~/.local/bin/tmux-url-open).
//
// URLs: what the terminal shows now (scrolled back or not), newest first,
// lettered. A loopback URL in a terminal on another machine opens as that
// machine's name (http://homelab:8000), which the Mac's browser reaches through
// ~/.config/proxy.pac and ~/.local/bin/ssh-tunnels. OSC 8 links show only their
// label, and Herdr doesn't give mods the link target: Cmd-click those.
// Servers: TCP ports listened on in the terminal's process tree (Claude Code's
// own port left out), found on its machine when the popup opens, numbered.
// Daemonised and Docker servers leave the tree, so they don't show.
//
// Keys, as in tmux's picker:
//   a letter, 1-9   open that URL or server and close
//   ↑ ↓ j k, ↵      move, open the highlighted row (a click opens one too)
//   y               copy the highlighted row
//   q               stop a server: the servers only, and a digit or ↵ sends it
//                   SIGTERM. tmux sent ctrl-c to the pane, but here that may be
//                   an agent's, and a server started with & ignores SIGINT.
//                   q again or esc closes.
// So the letters skip j, k, q and y.
// `herdr-app do urls.<key>` presses a key in an open popup (urls.a,
// urls.enter); the Herdr skill rules out synthetic keys in a real window.

import { View, div } from "gpui-kit";
import { v_flex, h_flex, ScrollHandle } from "gpui-base";
import { focused, terminals, panes, terminalRows, exec, notify, theme, settings, props, closeOverlay, nextCommand, checking } from "herdr";
import { screenLines, joinAppWrapped, findUrls, newestFirst, ellipsize, servers } from "./urls.js";

const LETTERS = "abcdefghilmnoprstuvwxz";
const ROW = 28;
// ps, a blank line, then the listening sockets with their pids: ss where it
// exists (Linux), else lsof (macOS). Each lists only my own processes' pids.
const LISTENERS = "ps -A -o pid= -o ppid=; echo; if command -v ss >/dev/null 2>&1; then ss -Hltnp; else lsof -nP -iTCP -sTCP:LISTEN -F pcn; fi";

// The rows the terminal shows: where it is scrolled to, or its last rows on the
// alternate screen (vim, Claude Code), where there is no scroll.
function visibleRows(address, height) {
  const scroll = panes().find((p) => p.terminal === address)?.scroll;
  const total = terminalRows(address, 0, 0)?.total ?? 0;
  const from = scroll ? scroll.offset : Math.max(0, total - height);
  const end = scroll ? scroll.offset + scroll.len : total;
  const rows = [];
  for (let at = from; at < end; at += 128) rows.push(...(terminalRows(address, at, Math.min(128, end - at))?.rows ?? []));
  return rows;
}

export default class Urls extends View {
  init(_props, cx) {
    this.handle = cx.focus_handle();
    this.handle.focus();
    this.list = ScrollHandle.new();
    this.at = 0;
    this.kill = false;
    this.servers = null; // null while looking
    // Read once: the popup doesn't move focus, and letters mustn't shift later.
    const address = focused()?.terminal;
    const term = terminals().find((x) => x.address === address);
    this.machine = address?.includes("/") ? address.slice(0, address.indexOf("/")) : null;
    const lines = term ? joinAppWrapped(screenLines(visibleRows(address, term.rows)), term.cols) : [];
    this.urls = newestFirst(findUrls(lines, this.machine)).slice(0, LETTERS.length).map((u, i) => ({ ...u, key: LETTERS[i] }));
    if (checking()) return;
    cx.spawn(async (cx) => {
      for (;;) if (this.press(await nextCommand(), cx)) cx.notify();
    });
    if (!term) return;
    cx.spawn(async (cx) => {
      try {
        const out = await exec("sh", ["-c", LISTENERS], { on: this.machine, timeout: 10000 });
        const host = this.machine ?? "localhost";
        this.servers = servers(out.stdout, term.pid, term.program?.agent ? term.foreground?.pid : null)
          .slice(0, 9)
          .map((s, i) => ({ ...s, key: String(i + 1), url: `http://${host}:${s.port}` }));
      } catch {
        this.servers = [];
      }
      cx.notify();
    });
  }

  rows() {
    return this.kill ? (this.servers ?? []) : [...this.urls, ...(this.servers ?? [])];
  }

  close() {
    closeOverlay(props().overlay);
  }

  // Opens with the system's URL handler: synchronous, so nothing has to outlive
  // the popup, and it takes only http(s) URLs, which is all this lists.
  act(r, cx) {
    if (!r) return;
    if (!this.kill) {
      cx.open_url(r.url);
      return this.close();
    }
    cx.spawn(async () => {
      try {
        const done = await exec("kill", ["-TERM", String(r.pid)], { on: this.machine });
        if (done.code) notify({ title: `Can't stop :${r.port}`, body: done.stderr.trim(), level: "error" });
      } finally {
        this.close();
      }
    });
  }

  // True when k was a key of ours.
  press(k, cx) {
    const rows = this.rows();
    const hit = rows.find((r) => r.key === k);
    if (k === "escape" || (k === "q" && this.kill)) this.close();
    else if (k === "q") {
      if (!this.servers?.length) return true;
      this.kill = true;
      this.at = 0;
    } else if (hit) this.act(hit, cx);
    else if (k === "enter") this.act(rows[this.at], cx);
    else if (k === "y" && rows[this.at]) {
      cx.write_to_clipboard(rows[this.at].url);
      notify({ title: "Copied", body: rows[this.at].url });
      this.close();
    } else if ((k === "down" || k === "j" || k === "up" || k === "k") && rows.length) {
      this.at = (this.at + (k === "down" || k === "j" ? 1 : rows.length - 1)) % rows.length;
      this.list.scroll_to_item(this.child[this.at] ?? 0);
    } else return false;
    return true;
  }

  render() {
    const t = theme();
    const mono = settings().font_family;
    const rows = this.rows();
    this.at = Math.min(this.at, Math.max(0, rows.length - 1));
    const children = [];
    this.child = []; // row index -> child index, for scroll_to_item
    const head = (text) => children.push(div().h(24).pt(8).px(10).text_size(11).text_color(t.dim).child(text));
    const note = (text) => children.push(h_flex().h(ROW).px(10).items_center().text_color(t.muted).child(text));
    const row = (r, i, label, more) => {
      this.child[i] = children.length;
      children.push(
        h_flex().id(`url-${i}`).flex_none().h(ROW).px(10).gap(10).items_center().rounded(6).cursor_pointer()
          .when(i === this.at, (el) => el.bg(t.hover))
          .hover((s) => s.bg(t.hover))
          .on_click((_e, cx) => this.act(r, cx))
          .child(div().w(14).flex_none().font_family(mono).text_color(this.kill ? t.blocked : t.accent).child(r.key))
          .child(div().flex_1().truncate().font_family(mono).text_size(12).text_color(t.foreground).child(label))
          .child(div().flex_none().text_size(11).text_color(t.dim).child(more)),
      );
    };

    if (!this.kill) {
      head("On screen");
      if (!this.urls.length) note("No URLs on screen");
      this.urls.forEach((u, i) => row(u, i, ellipsize(u.url, 80), u.more ? `+${u.more}` : ""));
    }
    head(`Servers · ${this.machine ?? "this computer"}`);
    if (!this.servers) note("Looking…");
    else if (!this.servers.length) note("None in this terminal");
    const first = this.kill ? 0 : this.urls.length;
    this.servers?.forEach((s, i) => row(s, first + i, s.url, s.name));

    const hint = this.kill ? "1-9 ↵ stop (SIGTERM)   q esc close" : `↵ open   y copy${this.servers?.length ? "   q stop a server" : ""}   esc close`;
    return v_flex()
      .id("urls")
      .track_focus(this.handle)
      .on_key_down((e, cx) => {
        if (!this.press(e.keystroke, cx)) return;
        cx.stop_propagation();
        cx.notify();
      })
      .w_full()
      .max_h(640)
      .p(14)
      .gap(6)
      .bg(t.popover)
      .text_size(13)
      .child(h_flex().items_center().px(10)
        .child(div().flex_1().text_size(15).font_semibold().text_color(t.foreground).child(this.kill ? "Stop a server" : "Open"))
        .child(div().text_size(11).text_color(t.dim).child(hint)))
      .child(v_flex().id("url-list").min_h(0).overflow_y_scrollbar().track_scroll(this.list).children(children));
  }
}
