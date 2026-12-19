#!/bin/sh
# Herdr's sheet-side/spaces.js with a count on each space row: how many of its
# agents are still working, on a dot in the colour of its most urgent agent
# state (Herdr's order: blocked > done > working > idle), the colour the folded
# sidebar's dot has. So a 0 says nothing runs there: have a look. Spaces with no
# agents show none. It stands in for Herdr's agents list, which
# layouts/tabs-below drops. Rebuilt from Herdr's copy on each apply; if a line
# this changes is gone, the last generated file stays and a warning says so.

set -eu

src="$HOME/.config/herdr-app/mods/sheet-side/spaces.js"
[ -f "$src" ] || { cat; exit 0; }

rows='  rows(t, collapsed, sp) {'
tail='.child(g ? this.gitTail(g, tree, w.name, t) : div().flex_1()),'
for text in "$rows" "$tail" 'const luminance = hex =>' 'function tone(t, status) {'; do
  if [ "$(grep -cF -- "$text" "$src")" != 1 ]; then
    echo "herdr sheet-side-counts: Herdr's spaces.js has no single '$text'; keeping the last one" >&2
    cat
    exit 0
  fi
done

echo 'import { agents as agentList } from "herdr";'
A="$rows" B="$rows this.working = workingBySpace();" \
C="$tail" D="${tail%,}.when(w.status !== null, (el) => el.child(agentCount(t, w.status, this.working.get(w.id) ?? 0)))," \
  perl -pe 's/\Q$ENV{A}\E/$ENV{B}/; s/\Q$ENV{C}\E/$ENV{D}/' "$src"
cat <<'JS'

// Agents working, per space id. A helper counts only with a pane of its own.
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
JS
