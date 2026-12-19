#!/bin/sh
# Herdr's sheet-side/menus.js, unchanged: main.js imports it.
src="$HOME/.config/herdr-app/mods/sheet-side/menus.js"
if [ -f "$src" ]; then cat "$src"; else cat; fi
