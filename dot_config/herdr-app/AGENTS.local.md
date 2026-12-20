# Tim's Herdr setup

These files come from chezmoi: the source is `~/.local/share/chezmoi`, under
`dot_config/herdr-app/`. Edit the source and run
`chezmoi apply ~/.config/herdr-app/<file>`; never edit the live files here,
the next apply overwrites them. Read that repo's `AGENTS.md` and the `chezmoi`
skill first.

- `keys.json`, `settings.json`, `layouts/*.json`: `modify_` scripts that
  merge my keys with jq into what Herdr writes, so Herdr's own changes stay.
- `mods/`: a folder whose source files are `modify_*.js` patches a shipped
  mod (patching Herdr's current copy); the others are my own mods.
- My keys follow tmux (`alt` + vim keys): see `modify_keys.json` in the source.
- Helpers outside this folder: `~/.local/bin/herdr-*`.
- On Omarchy the theme is Omarchy's `themes/omarchy.json`, from my template
  in `~/.config/omarchy/themed/herdr-app.json.tpl`.
