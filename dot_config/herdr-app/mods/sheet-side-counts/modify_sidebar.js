#!/bin/sh
# Herdr's sheet-side/sidebar.js, unchanged: main.js imports it.
src="$HOME/.config/herdr-app/mods/sheet-side/sidebar.js"
if [ -f "$src" ]; then cat "$src"; else cat; fi
