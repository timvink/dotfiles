#!/bin/sh
# Herdr's sidebar helpers for its tab bar, which mods/sheet-tabs-below/main.js
# imports unchanged.
src="$HOME/.config/herdr-app/mods/sheet-tabs/sidebar.js"
if [ -f "$src" ]; then cat "$src"; else cat; fi
