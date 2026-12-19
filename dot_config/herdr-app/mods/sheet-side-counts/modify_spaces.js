#!/bin/sh
# Herdr's sheet-side/spaces.js with a count on each space row: how many of its
# agents are still working, on a dot in the colour of its most urgent agent
# state (Herdr's order: blocked > done > working > idle), the colour the folded
# sidebar's dot has. So a 0 says nothing runs there: have a look. Spaces with no
# agents show none. It stands in for Herdr's agents list, which
# layouts/tabs-below drops.
#
# A machine Herdr can't reach (the Legion asleep) gets a Wake on its heading,
# and the space you're in being there asks "Wake legion?" (mods/wake): Enter.
#
# Rebuilt from Herdr's copy on each apply; if a line this changes is gone, the
# last generated file stays and a warning says so.

set -eu

src="$HOME/.config/herdr-app/mods/sheet-side/spaces.js"
[ -f "$src" ] || { cat; exit 0; }

rows='  rows(t, collapsed, sp) {'
tail='.child(g ? this.gitTail(g, tree, w.name, t) : div().flex_1()),'
state='.when(!connected && !rebuilt && !login, el => el.child(div().flex_none().child((machine?.state ?? "asleep").replace(/_/g, " "))))'
timers='    cx.timer.every(250, cx => { if (window()?.visible) this.checkNew(cx); });'
for text in "$rows" "$tail" "$state" "$timers" 'const luminance = hex =>' 'function tone(t, status) {'; do
  if [ "$(grep -cF -- "$text" "$src")" != 1 ]; then
    echo "herdr sheet-side-counts: Herdr's spaces.js has no single '$text'; keeping the last one" >&2
    cat
    exit 0
  fi
done

echo 'import { agents as agentList } from "herdr";'
A="$rows" B="$rows this.working = workingBySpace();" \
C="$tail" D="${tail%,}.when(Boolean(w.status), (el) => el.child(agentCount(t, w.status, this.working.get(w.id) ?? 0)))," \
E="$state" F="$state
          .when(Boolean(m) && !rebuilt && !login && ms.find((k) => k.name === m)?.layout === \"unavailable\", (el) => el.child(wakeLink(t, m)))" \
G="$timers" H="$timers cx.timer.every(1000, () => askToWake(this));" \
  perl -pe 's/\Q$ENV{A}\E/$ENV{B}/; s/\Q$ENV{C}\E/$ENV{D}/; s/\Q$ENV{E}\E/$ENV{F}/; s/\Q$ENV{G}\E/$ENV{H}/' "$src"
cat <<'JS'

// Agents working, per space id.
function workingBySpace() {
  const n = new Map();
  for (const a of agentList()) if (a.status === "working") n.set(a.space, (n.get(a.space) ?? 0) + 1);
  return n;
}

// Filled while there is news (working, blocked, done); a ring once you've seen it all (idle).
function agentCount(t, status, n) {
  const color = tone(t, status);
  const dark = /^#[0-9a-f]{6}$/i.test(color) && luminance(color) > 0.18;
  return h_flex().flex_none().h(16).min_w(16).px(4).rounded_full().items_center().justify_center()
    .text_size(10.5).font_bold()
    .when(status === "idle", (el) => el.border_1().border_color(color).text_color(t.dim))
    .when(status !== "idle", (el) => el.bg(color).text_color(dark ? "#1b1b1b" : "#ffffff"))
    .child(String(n));
}

const openWake = (machine, start) =>
  openOverlay({ mod: "wake", kind: "dialog", width: 420, height: 160, props: { machine, start } });

function wakeLink(t, m) {
  return div().id(`machine-wake-${m}`).flex_none().px(4).rounded(4).text_color(t.accent)
    .hover((s) => s.bg(t.hover)).tooltip(`Herdr can't reach ${m}. Click to wake it.`)
    .on_click((_e, cx) => { cx.stop_propagation(); openWake(m, true); })
    .child("Wake");
}

// Asks once Herdr has been without the shown space's machine for 3 s (hc gets
// through a short drop by itself), and once per visit: after Esc, not again
// until you come back to that space or the machine comes back. Its own timer:
// the sidebar's checks pause while the window is hidden, and the question
// should be waiting when you come back to it.
function askToWake(list) {
  const s = spaces().find((x) => x.active);
  const away = s?.machine && machines().find((x) => x.name === s.machine)?.layout === "unavailable";
  if (!away) return void (list.wakeAsk = null);
  if (list.wakeAsk?.space !== s.id) list.wakeAsk = { space: s.id, since: Date.now() };
  if (list.wakeAsk.asked || Date.now() - list.wakeAsk.since < 3000) return;
  list.wakeAsk.asked = true;
  openWake(s.machine, false);
}
JS
