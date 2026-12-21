#!/bin/bash
# macOS application firewall on, with stealth mode (no replies to pings or
# probes of closed ports). macOS ships with it off. Everything listening here
# authenticates (ah-mcp's bearer token, Syncthing's device IDs, AirPlay), so
# this is defence in depth for public Wi-Fi rather than a fix for an open port.
# It filters per app, not per network, so it can't confine a service to NetBird.
#
# Signed apps are allowed automatically. Unsigned ones (Homebrew's netbird and
# syncthing) prompt when they listen, and again after each Homebrew upgrade,
# since a rule is keyed to the Cellar path. Allow netbird: WireGuard packets
# arrive on its own socket. Syncthing either way: it dials the homelab hub.
#
# ah-mcp is blocked: it has no bind-address option, so it listens on every
# network, and Claude reaches it on 127.0.0.1, which the firewall never filters.
#
# Reads need no sudo, so an already-configured Mac applies without a prompt.
set -euo pipefail

fw=/usr/libexec/ApplicationFirewall/socketfilterfw

if ! "$fw" --getglobalstate | grep -q 'State = [12]'; then
    sudo "$fw" --setglobalstate on
    echo "=== chezmoi: firewall on ==="
fi
if ! "$fw" --getstealthmode | grep -q ' on'; then
    sudo "$fw" --setstealthmode on
    echo "=== chezmoi: firewall stealth mode on ==="
fi

ah_mcp="$HOME/.local/bin/ah-mcp"
if [ -x "$ah_mcp" ] && ! "$fw" --getappblocked "$ah_mcp" | grep -q 'is blocked'; then
    sudo "$fw" --add "$ah_mcp" >/dev/null
    sudo "$fw" --blockapp "$ah_mcp" >/dev/null
    echo "=== chezmoi: firewall blocks incoming connections to ah-mcp ==="
fi
