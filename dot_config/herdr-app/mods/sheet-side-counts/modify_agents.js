#!/bin/sh
# Herdr's sheet-side/agents.js, unchanged: main.js imports it.
src="$HOME/.config/herdr-app/mods/sheet-side/agents.js"
if [ -f "$src" ]; then cat "$src"; else cat; fi
