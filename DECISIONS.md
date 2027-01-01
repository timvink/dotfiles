# Decisions

Choices made while setting up machines. The detailed *why* lives in comments
next to the config.

## Machine kinds

- Detected, not prompted: `mac`, `omarchy`, `server` (any other Linux).
  See `.chezmoitemplates/machine`. `includeDesktop` follows from it.
- Prompted per machine: `includePrivate` (vault, home SSH hosts, Netbird,
  Proton, personal MCP servers).
- New Herdr projects and tmux sessions launch Codex via `co` on every machine.

## Omarchy

Stay as close to stock Omarchy as possible and port my config over one piece
at a time. On Omarchy, `.chezmoiignore` ignores the whole repo except an
allow-list; each ported piece adds its paths there and a line here.

An earlier port (Oct 2026) is kept on the local branch `archive/omarchy-v1`
to cherry-pick from. Its changes to this laptop were reset to stock on
2026-11-06; the files are in `~/omarchy-v1-reset-backup-2026-11-06*.tar.gz`.

Ported:

- Terminal: Ghostty, not Omarchy's default (tabs). Stock Omarchy config.
- Browsers: Chromium (Omarchy's) and Firefox, Firefox as default. By policy:
  Bitwarden (pointed at my Vaultwarden) everywhere, Vimium in Firefox, and
  the browsers' own password managers and autofill off.
  Firefox right-click/context-menu prefs are shared with the Mac through
  `.chezmoitemplates/firefox-user.js` (user.js in each default-release
  profile; policies can't set them). Password manager and autofill are
  already off by policy here, so those prefs are belt-and-suspenders.
- Keyboard (built-in only, keyd): Caps tap = Esc, hold 200 ms = Hyper,
  matching Karabiner on the Mac. No Compose key on the built-in keyboard.
  Hold S 150 ms = Alt (home-row mod for alt+hjkl), also as on the Mac: any
  key pressed sooner types s, so rolls are safe; plain s with Ctrl/Super/Alt/Hyper.
- Hyper app launcher in ~/.config/hypr/bindings.lua, same keys as the Mac:
  F Firefox, D Ghostty, R Obsidian, E Nautilus, A Spotify, W Signal ⇄
  WhatsApp, S Element, T TodoTim (its Omarchy shell plugin, installed from
  GitHub releases like the Mac app). Focus the open window, else launch. No
  repeat-to-cycle (I keep one window per app). The setup script installs
  Spotify, Signal, Element and the WhatsApp web app.
- Window switching, hybrid: Obsidian (7), Signal + WhatsApp (8) and Spotify
  (9) get dedicated workspaces; Firefox and Ghostty share the current one.
  Alt+Tab jumps to the previous window on any workspace, replacing Omarchy's
  cycle through the current workspace.
  Closing a window focuses the one used last (input.focus_on_close = 2).
- Netbird mesh VPN (private machines), no Tailscale.
- Nextcloud desktop client (homelab), started at login in the tray. Account
  and sync folders are set up by hand in the app, as on the Mac.
- Herdr desktop app with herdr-core, from upstream's installer (not the
  community-built AUR packages). It updates itself afterwards. Its keymap
  gets the tmux Alt keys merged in, Alt+f opens the projects picker and
  Alt+u the URL picker (once Herdr has run and written its own keys.json).
  The homelab is added as a Herdr machine once herdr-core is installed, as
  on the Mac. The tabs-below layout comes along; pick it in Settings > Look,
  as on the Mac. Herdr wears the Omarchy theme, which Omarchy itself writes
  to themes/omarchy.json on every switch; settings.json makes it the default,
  and my copy of Omarchy's herdr-app.json template swaps the agent colours to
  blue working and yellow done, as in tmux. No hook of my own, unlike tmux.
  agent-resume, from Claude's and Codex's hooks, makes kept terminals reopen
  their conversation after a reboot, as on the Mac.
- Docker: Omarchy's (base package, socket-activated). Sudoless via the docker
  group, which is root-equivalent; accepted on my own laptop. No Podman.
  Published ports bind to 127.0.0.1 by default (daemon.json `ip`), since
  they bypass ufw; LAN-facing services opt in explicitly. That covers the
  default bridge only: compose and Supabase networks need their own
  host_binding_ipv4 option.
- Agent config: shared AGENTS.md and skills, Claude/Codex/pi settings, MCP
  servers (with mcp-reconnect, which the homelab servers run under). Omarchy keeps its own skills linked beside mine and updates them.
  Codex uses my ChatGPT subscription; Azure is for the work devbox only.
- Git: my ~/.gitconfig over Omarchy's ~/.config/git/config (git reads
  Omarchy's first; mine wins per key). Kept from Omarchy: aliases, histogram
  diffs, rerere, sorting. Mine on top: diff-so-fancy pager, global gitignore,
  log format, gh as GitHub credential helper. Pull rebases and new repos
  start on main, on every machine now. No core.editor: git uses $EDITOR.
- Shell: bash with Omarchy's stock .bashrc, then my .bash_aliases. Mine win
  for `c` (clear), `t` (my tmux bootstrap), `cat` (bat), git shortcuts and
  the cc/co agent launchers. Omarchy's for `ls`/`lt` (eza; the Mac and
  servers now use the same aliases), `n` and $EDITOR. `ff` is fastfetch
  with my config, as on the Mac, not Omarchy's fzf picker. Sections
  that need unported pieces (pi via rbw) are fenced off in
  dot_bash_aliases.tmpl.
- tmux: my ~/.tmux.conf replaces Omarchy's (prefix stays Ctrl-b). Omarchy's
  tools source ~/.config/tmux/tmux.conf into a running server, so that file is
  a one-line `source-file ~/.tmux.conf`. The socket stays in /tmp (no
  TMUX_TMPDIR) so Omarchy's theme switch and restart scripts find the server.
  With it the agent status machinery: tab dots and notes (Codex hooks, pi
  extensions, the agent-pty shim for Claude, a bash prompt reaper), prefix+o
  overview, alt+f sessionizer, make/just port chip, resurrect/continuum.
  The sleep guard stays Mac-only.
- tmux colours follow the Omarchy theme: dot_tmux.conf reads every colour from
  @thm_* options (Catppuccin Mocha defaults, so the Mac and servers look the
  same), and a theme-set hook writes ~/.config/tmux/theme.conf from the
  theme's colors.toml and re-sources the config. Omarchy's own
  omarchy-theme-set-tmux still sets the pane colours and cursor.
- Opening URLs from the Mac: prefix+u (tmux-url-open) and nvim's gx and `o`
  go through my xdg-open shim, and so do $BROWSER and a typed `xdg-open` in
  Herdr terminals. It sends the URL to the Mac via the `legion` reverse tunnel
  over SSH, and from a Herdr terminal unless the laptop had keyboard or mouse
  input in the last 5 minutes (herdr-core can't say which Herdr app is
  looking); otherwise to the system xdg-open. Elsewhere the shim doesn't shadow
  xdg-open (/usr/bin is first on PATH) and $BROWSER stays Omarchy's.
- Vault and SSH (private): rbw built from source with the Vaultwarden
  encryptedFor patch (stock Arch rbw can't write), password prompt in the
  terminal that runs rbw (a Herdr pane used from the Mac too), else a desktop
  dialog (pinentry-rbw). ~/.ssh/config (its forwards are on the Mac, in ssh-tunnels).
  Rust via `omarchy install dev-env rust`, on PATH through ~/.bashrc.
- Shell watchdog (temporary): ~/.local/bin/omarchy-shell-watchdog, started
  from autostart.lua, kills the Omarchy shell when it stops answering IPC
  after an NVIDIA resume wedge so Omarchy's launcher relaunches it. Remove
  once omacom/omarchy#10108 is fixed: a post-update hook checks the issue and
  PR #12983 after each `omarchy update` and notifies when either is done.
- Obsidian vault via Syncthing: ~/Obsidian/vault syncs with the homelab hub
  (device tim-legion in timvink-homelab/syncthing/devices.txt). A modify_
  script registers the vault in ~/.config/obsidian/obsidian.json so Obsidian
  opens it; Obsidian keeps owning that file otherwise.
- Commit signing: this laptop has its own GPG key (43DDD099D7D191BE), on
  GitHub as "Omarchy laptop (legion-timvink)".
- GitHub over SSH: `gh repo clone` and `git clone git@github.com:…` work.
  Uses this laptop's own ~/.ssh/id_ed25519 (not a copy of the Mac's) rather
  than a dedicated GitHub key — one key, one agent entry, and ~/.ssh/config
  already points github.com at it. The public key is registered on GitHub as an
  authentication key ("GitHub CLI"). Both the registration (GitHub-side) and
  github.com in ~/.ssh/known_hosts (machine-local, not chezmoi-managed, since
  host keys are public) are redone per machine, not reproduced by this repo.
- Incoming SSH (`ssh legion` from the Mac, the phone's Termius and the
  homelab): sshd key-only, ufw allows port 22 on NetBird (wt0) only, not the
  LAN, since a LAN rule travels with the laptop. The homelab gets a full shell
  (no forwarding) so its agents can hand dev work to the laptop; it holds the
  vault, so a breach there reaches the laptop too, a tradeoff I accept. Keys in
  run_onchange_after_ssh-authorized-keys.sh.tmpl, not fetched from GitHub.
  The peer is in the NetBird tim-peers group (timvink-homelab netbird/).
- Closet dev box (this laptop only, by hostname): lid ignored on AC, Lenovo
  conservation mode, Wake-on-LAN on eno1 (NetworkManager default plus udev
  wakeup), suspend after 30 min without input, ssh, tmux output, a running agent
  or load (legion-autosuspend.timer; journalctl -t legion-autosuspend). The
  homelab wakes it: `ssh homelab wake-legion`; the Mac's `legion` command
  does that when needed. It is a Herdr machine on the Mac; an agent working in
  a Herdr terminal here counts as activity, and the Mac's alt+f picker offers
  to wake it while it sleeps (hc reconnects but can't wake it). Suspend, not shutdown: a laptop can't be powered on
  remotely, and the JetKVM runs off its USB, so it's dark while it sleeps.
- Immich ML for the homelab (this laptop only): the homelab's Immich sends
  face detection, smart search and OCR to an immich-machine-learning CUDA
  container here (RTX 3070) and falls back to its own CPU container while the
  laptop sleeps. Host networking so ufw applies (published Docker ports bypass
  it); ufw admits port 3003 on wt0 from the homelab only, since the endpoint
  has no authentication. GPU via CDI rather than the nvidia runtime, which
  would rewrite daemon.json. Its requests count as activity for
  legion-autosuspend. The image tag must match the homelab's Immich version.
- Omarchy: ~/.config/scw/config.yaml carries only scw's defaults (the gethumandesign
  organization, project and region), so the repo's deploy and log scripts run here; the
  keys stay in that repo's .env. The Mac keeps its own `scw init` file.
