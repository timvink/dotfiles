#!/bin/bash
set -euo pipefail

# Tools referenced by dot_bashrc / dot_bash_aliases.tmpl / dot_gitconfig.tmpl or
# required by Neovim: starship, uv, eza, bat, nvim, ripgrep, fd-find,
# diff-so-fancy, gh.
# Idempotent — chezmoi reruns this only when the file's hash changes.

echo "=== chezmoi: installing linux CLI tools ==="

NEED_UPDATE=0
install_if_missing() {
    local cmd="$1" pkg="$2"
    if ! command -v "$cmd" >/dev/null 2>&1; then
        if [ "$NEED_UPDATE" -eq 0 ]; then
            sudo apt-get update -y
            NEED_UPDATE=1
        fi
        sudo apt-get install -y "$pkg"
    fi
}

# tmux — terminal multiplexer. Not from apt: Ubuntu 26.04 ships 3.6. Upstream
# publishes only a source tarball, so build the pinned release into ~/.local
# (binary in ~/.local/bin shadows any leftover /usr/bin/tmux). Bump TMUX_VERSION
# and TMUX_SHA256 together to upgrade. A running server keeps its old version
# until `tmux kill-server`. The binary links the distro's ncurses, so a release
# upgrade can break it (`tmux -V` then fails); rerun this script to rebuild.
TMUX_VERSION=3.8
TMUX_SHA256=e79c699c7e949dccd0a4a125e17b8d1261e311b16979dbc8eb34542f3966d82e
if [ "$(tmux -V 2>/dev/null | awk '{print $2}')" != "$TMUX_VERSION" ] \
    || [ "$(command -v tmux)" != "$HOME/.local/bin/tmux" ]; then
    if [ "$NEED_UPDATE" -eq 0 ]; then
        sudo apt-get update -y
        NEED_UPDATE=1
    fi
    sudo apt-get install -y build-essential pkg-config bison libevent-dev libncurses-dev
    tmp=$(mktemp -d)
    curl -fsSL -o "$tmp/tmux.tar.gz" \
        "https://github.com/tmux/tmux/releases/download/${TMUX_VERSION}/tmux-${TMUX_VERSION}.tar.gz"
    echo "$TMUX_SHA256  $tmp/tmux.tar.gz" | sha256sum -c -
    tar -xzf "$tmp/tmux.tar.gz" -C "$tmp"
    ( cd "$tmp/tmux-${TMUX_VERSION}" && ./configure --prefix="$HOME/.local" && make -j"$(nproc)" && make install )
    rm -rf "$tmp"
fi

# jq — JSON processor. Needed at apply time, not just interactively: the
# modify_ scripts that merge managed keys into ~/.claude/settings.json and
# ~/.pi/agent/settings.json shell out to it, and chezmoi fails the file if it's
# missing.
install_if_missing jq jq

# bat — shipped as 'batcat' on Debian/Ubuntu; symlink to 'bat' in ~/.local/bin
install_if_missing batcat bat
mkdir -p "$HOME/.local/bin"
if [ ! -e "$HOME/.local/bin/bat" ] && command -v batcat >/dev/null 2>&1; then
    ln -s "$(command -v batcat)" "$HOME/.local/bin/bat"
fi

# neovim — apt ships 0.9.x on Ubuntu 24.04 but LazyVim needs >= 0.11.2, so we
# install the upstream prebuilt tarball into ~/.local/opt and symlink to ~/.local/bin.
NVIM_MIN_MAJOR=0
NVIM_MIN_MINOR=11
nvim_ok=0
if command -v nvim >/dev/null 2>&1; then
    ver=$(nvim --version | head -1 | sed -E 's/^NVIM v([0-9]+)\.([0-9]+).*/\1 \2/')
    maj=${ver% *}; min=${ver#* }
    if [ "$maj" -gt "$NVIM_MIN_MAJOR" ] || { [ "$maj" -eq "$NVIM_MIN_MAJOR" ] && [ "$min" -ge "$NVIM_MIN_MINOR" ]; }; then
        nvim_ok=1
    fi
fi
if [ "$nvim_ok" -eq 0 ]; then
    # The symlink in ~/.local/bin will shadow any apt-installed /usr/bin/nvim
    # since ~/.local/bin comes first on PATH.
    mkdir -p "$HOME/.local/opt" "$HOME/.local/bin"
    tmp=$(mktemp -d)
    # Auto-pick the right arch tarball name (nvim-linux-x86_64 since v0.10.4).
    arch=$(uname -m)
    case "$arch" in
        x86_64) nvim_arch=linux-x86_64 ;;
        aarch64) nvim_arch=linux-arm64 ;;
        *) echo "Unsupported arch for nvim prebuilt: $arch" >&2; exit 1 ;;
    esac
    curl -fsSL -o "$tmp/nvim.tar.gz" \
        "https://github.com/neovim/neovim/releases/latest/download/nvim-${nvim_arch}.tar.gz"
    tar -xzf "$tmp/nvim.tar.gz" -C "$tmp"
    rm -rf "$HOME/.local/opt/nvim"
    mv "$tmp/nvim-${nvim_arch}" "$HOME/.local/opt/nvim"
    ln -sf "$HOME/.local/opt/nvim/bin/nvim" "$HOME/.local/bin/nvim"
    rm -rf "$tmp"
fi

# ripgrep — provides `rg`, which LazyVim uses for project-wide text search
# (including <leader>sg).
install_if_missing rg ripgrep

# fd — Snacks explorer needs it for search even though the unfiltered tree
# works without it. Debian/Ubuntu call the binary `fdfind`; Snacks accepts both.
install_if_missing fdfind fd-find


# fzf — fuzzy finder (ctrl-r history, ctrl-t files). Not from apt: Ubuntu's fzf
# (0.44 on 24.04) predates `fzf --bash`/`--zsh` (0.48), which the shell rcs use to
# load the key bindings, and lags the --no-input that tmux-url-open wants (0.59).
# Install the pinned upstream static binary into ~/.local/bin, which shadows any
# leftover /usr/bin/fzf. Bump FZF_VERSION to upgrade.
FZF_VERSION=0.74.4
if [ "$(fzf --version 2>/dev/null | awk '{print $1}')" != "$FZF_VERSION" ] \
    || [ "$(command -v fzf)" != "$HOME/.local/bin/fzf" ]; then
    case "$(uname -m)" in
        x86_64) fzf_arch=linux_amd64 ;;
        aarch64) fzf_arch=linux_arm64 ;;
        *) echo "Unsupported arch for fzf prebuilt: $(uname -m)" >&2; exit 1 ;;
    esac
    mkdir -p "$HOME/.local/bin"
    tmp=$(mktemp -d)
    curl -fsSL -o "$tmp/fzf.tar.gz" \
        "https://github.com/junegunn/fzf/releases/download/v${FZF_VERSION}/fzf-${FZF_VERSION}-${fzf_arch}.tar.gz"
    tar -xzf "$tmp/fzf.tar.gz" -C "$tmp"
    install -m 755 "$tmp/fzf" "$HOME/.local/bin/fzf"
    rm -rf "$tmp"
fi

# xclip — clipboard backend for img-clip.nvim (paste images into markdown).
# X11 only; if a VM ever runs Wayland, swap to wl-clipboard.
install_if_missing xclip xclip

# imagemagick (IM7 `magick`) — snacks.image shells out to the unified `magick`
# binary for in-buffer .png/.jpg previews. Only ImageMagick 7 ships it; Ubuntu
# <= 24.04 / Debian <= bookworm package IM6 (binary `convert`, no `magick`), so
# apt can't deliver it there. Take apt's `magick` only when it's actually IM7,
# else drop ImageMagick's official portable binary into ~/.local/opt and symlink
# it (same vendoring pattern as nvim/diff-so-fancy below; extracted rather than
# run in place so it works headless without FUSE). Inline preview over SSH also
# needs the xterm-ghostty terminfo (run_onchange_setup_ghostty_terminfo.sh) and a
# graphics-capable outer terminal.
if ! command -v magick >/dev/null 2>&1; then
    if [ "$NEED_UPDATE" -eq 0 ]; then
        sudo apt-get update -y
        NEED_UPDATE=1
    fi
    # apt ships IM7 only on Ubuntu 24.10+ / Debian trixie (version epoch 8:7.x);
    # install from apt only there, so older releases fall through to the binary.
    if apt-cache show imagemagick 2>/dev/null | grep -q '^Version: 8:7'; then
        sudo apt-get install -y imagemagick
    fi
fi
if ! command -v magick >/dev/null 2>&1; then
    # Only an x86_64 portable binary is published upstream; other arches fall
    # back to no preview (best-effort on the VMs).
    case "$(uname -m)" in
        x86_64) im_url="https://imagemagick.org/archive/binaries/magick" ;;
        *) im_url=""; echo "imagemagick: no portable binary for $(uname -m); image preview disabled." >&2 ;;
    esac
    if [ -n "$im_url" ]; then
        mkdir -p "$HOME/.local/opt" "$HOME/.local/bin"
        tmp=$(mktemp -d)
        if curl -fsSL -o "$tmp/magick.appimage" "$im_url"; then
            chmod +x "$tmp/magick.appimage"
            # Extract (no FUSE needed) and symlink AppRun, which sets up the
            # bundled libs and dispatches to magick when invoked as `magick`.
            if ( cd "$tmp" && ./magick.appimage --appimage-extract >/dev/null 2>&1 ); then
                rm -rf "$HOME/.local/opt/imagemagick"
                mv "$tmp/squashfs-root" "$HOME/.local/opt/imagemagick"
                ln -sf "$HOME/.local/opt/imagemagick/AppRun" "$HOME/.local/bin/magick"
            else
                echo "imagemagick: AppImage extract failed; image preview disabled." >&2
            fi
        else
            echo "imagemagick: download failed ($im_url); image preview disabled." >&2
        fi
        rm -rf "$tmp"
    fi
fi

# eza — not in default Ubuntu repos; use the official gierens apt repo
if ! command -v eza >/dev/null 2>&1; then
    sudo mkdir -p /etc/apt/keyrings
    if [ ! -f /etc/apt/keyrings/gierens.gpg ]; then
        wget -qO- https://raw.githubusercontent.com/eza-community/eza/main/deb.asc \
            | sudo gpg --dearmor -o /etc/apt/keyrings/gierens.gpg
        sudo chmod 644 /etc/apt/keyrings/gierens.gpg
    fi
    if [ ! -f /etc/apt/sources.list.d/gierens.list ]; then
        echo "deb [signed-by=/etc/apt/keyrings/gierens.gpg] http://deb.gierens.de stable main" \
            | sudo tee /etc/apt/sources.list.d/gierens.list >/dev/null
        sudo chmod 644 /etc/apt/sources.list.d/gierens.list
    fi
    sudo apt-get update -y
    sudo apt-get install -y eza
fi

# starship — prefer distro packages. Ubuntu only ships this from 25.04 onward;
# on older releases, install it manually with a reviewed package-manager path
# (e.g. Linuxbrew or cargo) rather than piping the upstream install script to root.
if ! command -v starship >/dev/null 2>&1; then
    if [ "$NEED_UPDATE" -eq 0 ]; then
        sudo apt-get update -y
        NEED_UPDATE=1
    fi
    if apt-cache show starship >/dev/null 2>&1; then
        sudo apt-get install -y starship
    else
        echo "starship is not available in this apt release; install via Linuxbrew or cargo." >&2
    fi
fi

# uv — install the PyPI-published binary into an isolated pipx environment.
if ! command -v uv >/dev/null 2>&1 && [ ! -x "$HOME/.local/bin/uv" ]; then
    install_if_missing pipx pipx
    pipx install uv
fi

# fastfetch — neofetch-style system info (config in ~/.config/fastfetch).
# In Ubuntu's universe repo from 24.04 on; older releases lack it, so fall back
# to the upstream prebuilt .deb. Release assets are named by kernel arch
# (amd64 / aarch64), which differs from dpkg's arm64 — map it.
if ! command -v fastfetch >/dev/null 2>&1; then
    if [ "$NEED_UPDATE" -eq 0 ]; then
        sudo apt-get update -y
        NEED_UPDATE=1
    fi
    if apt-cache show fastfetch >/dev/null 2>&1; then
        sudo apt-get install -y fastfetch
    else
        case "$(dpkg --print-architecture)" in
            amd64) ff_arch=amd64 ;;
            arm64) ff_arch=aarch64 ;;
            *) echo "Unsupported arch for fastfetch prebuilt .deb; skipping." >&2; ff_arch="" ;;
        esac
        if [ -n "$ff_arch" ]; then
            tmp=$(mktemp -d)
            curl -fsSL -o "$tmp/fastfetch.deb" \
                "https://github.com/fastfetch-cli/fastfetch/releases/latest/download/fastfetch-linux-${ff_arch}.deb"
            sudo apt-get install -y "$tmp/fastfetch.deb"
            rm -rf "$tmp"
        fi
    fi
fi

# gh — GitHub CLI, not in default Ubuntu repos; use the official cli.github.com apt repo
if ! command -v gh >/dev/null 2>&1; then
    sudo mkdir -p -m 755 /etc/apt/keyrings
    if [ ! -f /etc/apt/keyrings/githubcli-archive-keyring.gpg ]; then
        wget -qO- https://cli.github.com/packages/githubcli-archive-keyring.gpg \
            | sudo tee /etc/apt/keyrings/githubcli-archive-keyring.gpg >/dev/null
        sudo chmod 644 /etc/apt/keyrings/githubcli-archive-keyring.gpg
    fi
    if [ ! -f /etc/apt/sources.list.d/github-cli.list ]; then
        echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" \
            | sudo tee /etc/apt/sources.list.d/github-cli.list >/dev/null
        sudo chmod 644 /etc/apt/sources.list.d/github-cli.list
    fi
    sudo apt-get update -y
    sudo apt-get install -y gh
fi

# diff-so-fancy — not in Ubuntu apt; ships as a Perl script + lib from GitHub.
# Install the tagged release tree into ~/.local/opt and symlink the script.
DSF_VERSION=1.4.10
if ! command -v diff-so-fancy >/dev/null 2>&1 \
    || [ "$(diff-so-fancy --version </dev/null 2>/dev/null | awk '/^Diff-so-fancy/ {print $2; exit}')" != "$DSF_VERSION" ]; then
    mkdir -p "$HOME/.local/opt" "$HOME/.local/bin"
    tmp=$(mktemp -d)
    curl -fsSL -o "$tmp/dsf.tar.gz" \
        "https://github.com/so-fancy/diff-so-fancy/archive/refs/tags/v${DSF_VERSION}.tar.gz"
    tar -xzf "$tmp/dsf.tar.gz" -C "$tmp"
    rm -rf "$HOME/.local/opt/diff-so-fancy"
    mv "$tmp/diff-so-fancy-${DSF_VERSION}" "$HOME/.local/opt/diff-so-fancy"
    ln -sf "$HOME/.local/opt/diff-so-fancy/diff-so-fancy" "$HOME/.local/bin/diff-so-fancy"
    rm -rf "$tmp"
fi

# xterm-ghostty terminfo is installed separately by
# run_onchange_setup_ghostty_terminfo.sh, from a vendored `infocmp -x
# xterm-ghostty`, so snacks.image can detect Ghostty over SSH even on the
# az-ssh'd devbox where Ghostty's own ssh-terminfo integration never runs (it
# only wraps the shell's `ssh`, not `az ssh`). The TERM fallback in dot_bashrc
# covers the gap before that script first applies.


# agy — antigravity CLI
if ! command -v agy >/dev/null 2>&1; then
    curl -fsSL https://antigravity.google/cli/install.sh | bash
fi

# node — needed by pi and agent-browser below. agent-browser wants >= 24, while
# Ubuntu 24.04's apt nodejs is 18.x, so install the upstream prebuilt
# tarball into ~/.local/opt and symlink node/npm/npx into ~/.local/bin (same
# vendoring pattern as nvim / imagemagick / diff-so-fancy above). Follows the
# v24 LTS *line* rather than a pinned patch, so reapplying picks up security
# releases; the version gate below means that only happens on a box whose node
# is missing or too old, never as a surprise upgrade.
NODE_MIN_VERSION=24.22.1
NODE_LTS_DIST=https://nodejs.org/dist/latest-v24.x
node_ok=0
if command -v node >/dev/null 2>&1; then
    ver=$(node --version | sed 's/^v//')
    if dpkg --compare-versions "$ver" ge "$NODE_MIN_VERSION"; then
        node_ok=1
    fi
fi
if [ "$node_ok" -eq 0 ]; then
    mkdir -p "$HOME/.local/opt" "$HOME/.local/bin"
    arch=$(uname -m)
    case "$arch" in
        x86_64) node_arch=linux-x64 ;;
        aarch64) node_arch=linux-arm64 ;;
        *) echo "Unsupported arch for node prebuilt: $arch" >&2; exit 1 ;;
    esac
    # The release directory listing names the current patch on the LTS line.
    node_tarball=$(curl -fsSL "$NODE_LTS_DIST/" \
        | grep -o "node-v[0-9.]*-${node_arch}\.tar\.gz" | head -1 || true)
    if [ -z "$node_tarball" ]; then
        echo "Could not resolve a Node LTS tarball for $node_arch" >&2
        exit 1
    fi
    tmp=$(mktemp -d)
    curl -fsSL -o "$tmp/node.tar.gz" "$NODE_LTS_DIST/$node_tarball"
    curl -fsSL -o "$tmp/SHASUMS256.txt" "$NODE_LTS_DIST/SHASUMS256.txt"
    checksum=$(awk -v filename="$node_tarball" '$2 == filename { print $1 }' "$tmp/SHASUMS256.txt")
    [ -n "$checksum" ] || { echo 'Node release checksum is missing' >&2; exit 1; }
    printf '%s  %s\n' "$checksum" "$tmp/node.tar.gz" | sha256sum --check --status
    # Preserve global tools (pi, bw, agent-browser) during runtime upgrades.
    mkdir -p "$HOME/.local/opt/node"
    tar -xzf "$tmp/node.tar.gz" --strip-components=1 -C "$HOME/.local/opt/node"
    dpkg --compare-versions "$("$HOME/.local/opt/node/bin/node" --version | sed 's/^v//')" ge "$NODE_MIN_VERSION"
    # ~/.local/bin comes first on PATH, so these shadow any apt-installed node.
    for node_bin in node npm npx; do
        ln -sf "$HOME/.local/opt/node/bin/$node_bin" "$HOME/.local/bin/$node_bin"
    done
    rm -rf "$tmp"
fi

# agent-browser — browser automation for coding agents. Install the native CLI
# through npm and keep its Chrome for Testing build ready for headless UI checks.
# The explicit prefix matches the vendored Node layout and avoids writing /usr.
if ! command -v agent-browser >/dev/null 2>&1; then
    export PATH="$HOME/.local/bin:$PATH"
    hash -r 2>/dev/null || true
    npm install --global --prefix "$HOME/.local/opt/node" agent-browser
    ln -sf "$HOME/.local/opt/node/bin/agent-browser" "$HOME/.local/bin/agent-browser"
fi
agent-browser install --with-deps

# pi — agent harness. The upstream installer wraps `npm install -g
# @earendil-works/pi-coding-agent` with a Node version check and prefix
# selection; with no tty it skips its confirmation menu and installs, so it's
# safe from a chezmoi script. It needs the node above already on PATH: its own
# Node-install path is interactive and would bail here. Skills and instructions
# are wired up separately (private_dot_pi/private_agent/); see agents/README.md.
if ! command -v pi >/dev/null 2>&1 && [ ! -x "$HOME/.local/bin/pi" ]; then
    (
        export PATH="$HOME/.local/bin:$PATH"
        curl -fsSL https://pi.dev/install.sh | sh
    )
    # With the vendored node, npm's global prefix is ~/.local/opt/node, which
    # isn't on PATH — so pi lands beside it and would be invisible. Link it in
    # next to node/npm/npx. (On a box with a new-enough system node the
    # installer picks the ~/.local prefix itself and this is a no-op.)
    if [ ! -e "$HOME/.local/bin/pi" ] && [ -x "$HOME/.local/opt/node/bin/pi" ]; then
        ln -sf "$HOME/.local/opt/node/bin/pi" "$HOME/.local/bin/pi"
    fi
fi

# bubblewrap — Codex's sandbox. Codex falls back to a bundled bwrap without it,
# but Ubuntu 24.04+ restricts unprivileged user namespaces through AppArmor
# (kernel.apparmor_restrict_unprivileged_userns=1), and only the packaged
# /usr/bin/bwrap has the AppArmor profile that allows them. With the bundled
# one every sandboxed command dies with "bwrap: loopback: Failed RTM_NEWADDR".
install_if_missing bwrap bubblewrap
# Ubuntu 24.04's apparmor ships no bwrap profile, so give /usr/bin/bwrap (and
# only it) the `userns` permission, in the same shape as the stock profiles
# for buildah, chrome and the rest. Everything else stays restricted.
if [ "$(sysctl -n kernel.apparmor_restrict_unprivileged_userns 2>/dev/null)" = 1 ] \
    && [ ! -e /etc/apparmor.d/bwrap ] && ! grep -qs 'profile bwrap' /etc/apparmor.d/*; then
    sudo tee /etc/apparmor.d/bwrap >/dev/null <<'PROFILE'
# Lets bubblewrap create unprivileged user namespaces (Codex's sandbox).
# Installed by chezmoi run_onchange_setup_packages_linux.sh.
abi <abi/4.0>,
include <tunables/global>

profile bwrap /usr/bin/bwrap flags=(unconfined) {
  userns,

  include if exists <local/bwrap>
}
PROFILE
    sudo apparmor_parser -r /etc/apparmor.d/bwrap
fi

# codex — OpenAI's Codex CLI (the `co` alias). The npm build, as on macOS: it
# vendors the `codex-code-mode-host` sidecar that every command spawns (see
# setup_packages_darwin). Same vendored-node prefix and symlink as
# agent-browser. `codex update` self-updates, so this only covers a box that
# has no codex yet.
if ! command -v codex >/dev/null 2>&1; then
    export PATH="$HOME/.local/bin:$PATH"
    hash -r 2>/dev/null || true
    npm install --global --prefix "$HOME/.local/opt/node" @openai/codex
    ln -sf "$HOME/.local/opt/node/bin/codex" "$HOME/.local/bin/codex"
fi

# Personal vault and VPN tools are installed by setup_private_packages_linux.

# sshfs — lets this box reverse-mount the Mac's ~/Downloads (read-only) at
# ~/mac-downloads automatically while I'm connected (the Mac's `devbox`/`homelab`
# scripts bring it up on connect). Only the sshfs client + FUSE are
# needed here (kernel /dev/fuse + fusermount3, both present on the Ubuntu images);
# the Mac side provides dpipe via `vde`.
install_if_missing sshfs sshfs

# adb — the homelab hosts a spare Android phone on USB for on-device debugging;
# agents drive it over `ssh homelab adb …`. The apt package pulls in the udev
# rules that let the plugdev group open the device without root.
if [ "$(hostname)" = "homelab" ]; then
    install_if_missing adb adb
fi

# usbmuxd — the homelab also hosts a test iPad on USB, driven by
# timvink-homelab's ipad/ipad.sh. udev starts it when the iPad is plugged in;
# ipad.sh runs a pinned pymobiledevice3 over it through uvx.
if [ "$(hostname)" = "homelab" ]; then
    install_if_missing usbmuxd usbmuxd
fi

echo "=== chezmoi: linux CLI tools ready ==="
