#!/bin/sh
# Herdr's notifications (mods/toast) without its own agent notes, "An agent
# needs you" and "An agent finished": the agents list and the status colours
# say that already. Those notes are the ones whose click goes to the agent
# (action agent.focus); they close at once. Errors and every other note stay.
# layouts/tabs-below picks this mod with its root "toast".
# Rebuilt from Herdr's copy on each apply, so Herdr's fixes carry over. If a
# line this changes is gone, the last generated file stays and a warning says so.

set -eu

src="$HOME/.config/herdr-app/mods/toast/main.js"
[ -f "$src" ] || { cat; exit 0; }

for text in 'export default class Toast extends View {' 'const p = props() ?? {};'; do
  if [ "$(grep -cF -- "$text" "$src")" != 1 ]; then
    echo "herdr quiet-toast: Herdr's toast has no single '$text'; keeping the last one" >&2
    cat
    exit 0
  fi
done

sed -e '/export default class Toast extends View {/a\
  init() {\
    const p = props() ?? {};\
    if (p.action?.name === "agent.focus") closeOverlay(p.overlay);\
  }\
' \
  -e 's/const p = props() ?? {};/&\
    if (p.action?.name === "agent.focus") return div();/' \
  "$src"
