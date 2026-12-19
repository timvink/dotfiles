#!/bin/sh
# Herdr's tab bar (mods/sheet-tabs) turned upside down for layouts/tabs-below:
# the active tab hangs from the terminal above it (rounded at the bottom, its
# feet at the top), and the bar's buttons sit at its top edge. The traffic
# lights stay at the window's top, so the bar leaves no room for them.
# Rebuilt from Herdr's copy on each apply, so Herdr's fixes carry over. If a
# line this changes is gone, the last generated file stays and a warning says so.

set -eu

src="$HOME/.config/herdr-app/mods/sheet-tabs/main.js"
[ -f "$src" ] || { cat; exit 0; }

for text in 'const lightsPadding = w?.platform' 'mods/sheet-tabs/foot-' \
  '.absolute().bottom(0)' '.rounded_t(9)' '.self_end()' \
  'id("tab-scroll").h_full().items_end()' 'openOverlay({ mod: "sheet-tabs",'; do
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
  "$src"
