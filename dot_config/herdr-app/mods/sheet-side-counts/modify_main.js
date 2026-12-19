#!/bin/sh
# Herdr's sheet-side/main.js with the folded sidebar's expand button (») under
# the spaces. Herdr draws it under the agents list, which layouts/tabs-below
# drops, and with the title bar hidden it is the folded sidebar's only one.
# Rebuilt from Herdr's copy on each apply; if the line this changes is gone,
# the last generated file stays and a warning says so.

set -eu

src="$HOME/.config/herdr-app/mods/sheet-side/main.js"
[ -f "$src" ] || { cat; exit 0; }

end='.children(spaceRows));'
if [ "$(grep -cF -- "$end" "$src")" != 1 ]; then
  echo "herdr sheet-side-counts: Herdr's main.js has no single '$end'; keeping the last one" >&2
  cat
  exit 0
fi

A="$end" B='.children(spaceRows))
      .when(narrow, el => el.child(h_flex().h(28).flex_none().items_center().justify_center()
        .child(div().id("sheet-spaces-expand").text_color(t.dim).hover(s => s.text_color(t.foreground)).tooltip("Expand sidebar")
          .on_click(toggleSidebar).child("»"))));' \
  perl -pe 's/\Q$ENV{A}\E/$ENV{B}/' "$src"
