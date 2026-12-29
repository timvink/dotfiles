#!/bin/sh
# Herdr's tab bar (mods/sheet-tabs) turned upside down for layouts/tabs-below:
# the active tab hangs from the terminal above it (rounded at the bottom, its
# feet at the top), and the bar's buttons sit at its top edge. The traffic
# lights stay at the window's top, so the bar leaves no room for them. A tab
# running a server shows its ports (ports.js): green, and on the active tab
# lighter (tmux's green tint), or darker on a light sheet so it still reads.
# Each tab leads with its number, the one `hc ls` shows in `where` (space / N),
# so I can tell an agent "talk to the agent in tab 2".
# Rebuilt from Herdr's copy on each apply, so Herdr's fixes carry over. If a
# line this changes is gone, the last generated file stays and a warning says so.

set -eu

src="$HOME/.config/herdr-app/mods/sheet-tabs/main.js"
[ -f "$src" ] || { cat; exit 0; }

for text in 'const lightsPadding = w?.platform' 'mods/sheet-tabs/foot-' \
  '.absolute().bottom(0)' '.rounded_t(9)' '.self_end()' \
  'id("tab-scroll").h_full().items_end()' 'openOverlay({ mod: "sheet-tabs",' \
  'from "./sidebar.js";' 'this.shown = shown;' 'function mix(background, foreground, weight)' \
  '.child(div().min_w(0).max_w(170).truncate().child(name))' \
  '.when(Boolean(program?.icon), el => el.child(div().flex_none().opacity(c.active ? 1 : 0.6)'; do
  if ! grep -qF -- "$text" "$src"; then
    echo "herdr sheet-tabs-below: Herdr's sheet-tabs has no '$text'; keeping the last one" >&2
    cat
    exit 0
  fi
done

sed -e 's/const lightsPadding = w?\.platform/const lightsPadding = false \&\& w?.platform/' \
  -e 's#mods/sheet-tabs/foot-#mods/sheet-tabs-below/foot-#' \
  -e 's/\.absolute()\.bottom(0)/.absolute().top(0)/' \
  -e 's/\.rounded_t(9)/.rounded_b(9)/' \
  -e 's/\.self_end()/.self_start()/g' \
  -e 's/id("tab-scroll")\.h_full()\.items_end()/id("tab-scroll").h_full().items_start()/' \
  -e 's/openOverlay({ mod: "sheet-tabs",/openOverlay({ mod: "sheet-tabs-below",/' \
  -e '/from "\.\/sidebar\.js";/a\
import { trackPorts } from "./ports.js";' \
  -e 's/this\.shown = shown;/& trackPorts(this, shown, cx);/' \
  -e 's/^\( *\)\(\.when(Boolean(program?\.icon), el => el\.child(div()\.flex_none()\.opacity(c\.active ? 1 : 0\.6)\)/\1.when(!squeeze, el => el.child(div().flex_none().text_color(t.dim).child(String(i + 1))))\
\1\2/' \
  -e 's/\.child(div()\.min_w(0)\.max_w(170)\.truncate()\.child(name))/&\
        .when(!squeeze \&\& Boolean(this.ports?.get(c.id)), el => el.child(div().flex_none().text_color(c.active ? mix(t.ansi2, sheetInk ?? (settings().dark ? "#ffffff" : "#000000"), 0.4) : t.ansi2).child(this.ports.get(c.id))))/' \
  "$src"
