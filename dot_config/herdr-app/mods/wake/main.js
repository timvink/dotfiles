// "Wake legion?": a dialog for a machine Herdr can't reach. The sidebar
// (mods/sheet-side-counts) asks it when the space you're in lives there, and
// its machine heading's Wake opens it already waking (props.start). Enter
// runs ~/.local/bin/herdr-wake, which wakes the machine if it sleeps (the
// Legion) and reconnects Herdr. It closes once Herdr has that machine's spaces
// again, also when it came back unasked, and gets out of the way when you go
// to a space elsewhere, as Esc does. A wake carries on without it (an exec
// outlives its dialog), and a dialog opened meanwhile shows that wake.

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { machines, spaces, exec, props, closeOverlay, theme } from "herdr";

const ready = (m) => machines().find((x) => x.name === m)?.layout === "ready";
const shown = () => spaces().find((s) => s.active);

// When each machine's last wake began: module state, so every copy sees it,
// also after the one that started it closed.
const began = new Map();
const LONG = 150000; // herdr-wake itself waits up to 120 s

export default class Wake extends View {
  init(_props, cx) {
    this.handle = cx.focus_handle();
    this.handle.focus();
    this.space = shown()?.id;
    cx.timer.every(500, (cx) => this.tick(cx));
    if (Date.now() - (began.get(props().machine) ?? 0) < LONG) this.waking = true;
    else if (props().start) this.wake(cx);
  }

  tick(cx) {
    const { machine, overlay } = props();
    if (ready(machine)) return closeOverlay(overlay);
    const s = shown();
    if (s?.id !== this.space) {
      this.space = s?.id;
      if ((s?.machine ?? null) !== machine) return closeOverlay(overlay);
    }
    // Showing a wake another copy started: give up when herdr-wake would have.
    if (this.waking && !this.mine && Date.now() - (began.get(machine) ?? 0) >= LONG) {
      this.waking = false;
      this.error = "It didn't come back in time.";
      cx.notify();
    }
  }

  wake(cx) {
    if (this.waking) return;
    this.waking = this.mine = true;
    this.error = null;
    began.set(props().machine, Date.now());
    cx.notify();
    cx.spawn(async (cx) => {
      const r = await exec("sh", ["-c", '"$HOME/.local/bin/herdr-wake" "$1"', "sh", props().machine], { timeout: 180000 })
        .catch((e) => ({ code: 1, stderr: String(e?.message ?? e) }));
      // Woken: the timer closes the dialog once Herdr has its spaces.
      if (r.code !== 0) {
        this.error = r.stderr.trim().split("\n").pop() || `herdr-wake exited with ${r.code}`;
        this.waking = this.mine = false;
        began.delete(props().machine);
      }
      cx.notify();
    });
  }

  render() {
    const t = theme();
    const m = props().machine;
    const title = this.waking ? `Waking ${m}…` : this.error ? `Couldn't wake ${m}` : `Wake ${m}?`;
    const body = this.waking
      ? "Up to two minutes. Its terminals come back as they were; closing this doesn't stop it."
      : this.error ?? `Herdr can't reach ${m}: it's asleep or offline. Its terminals come back as they were.`;
    const hint = this.waking ? "esc close" : this.error ? "↵ try again   esc close" : "↵ wake   esc not now";
    return v_flex()
      .id("wake")
      .track_focus(this.handle)
      .on_key_down((e, cx) => {
        if (e.key === "enter") this.wake(cx);
        else if (e.key === "escape") closeOverlay(props().overlay);
        else return;
        cx.stop_propagation();
      })
      .size_full()
      .p(18)
      .gap(10)
      .bg(t.popover)
      .text_size(13)
      .child(h_flex().gap(9).items_center()
        .child(this.waking
          ? svg("mods/workspace-chrome/spinner.svg").size(14).flex_none().text_color(t.working).spin(900)
          : svg("mods/workspace-chrome/server.svg").size(14).flex_none().text_color(this.error ? t.blocked : t.dim))
        .child(div().flex_1().text_size(15).font_semibold().text_color(t.foreground).child(title)))
      .child(div().flex_1().min_h(0).text_color(this.error ? t.blocked : t.muted).child(body))
      .child(h_flex().justify_end().text_size(11).text_color(t.dim).child(hint));
  }
}
