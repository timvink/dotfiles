#!/bin/bash
# macOS application firewall on, with stealth mode (no replies to pings or
# probes of closed ports). macOS ships with it off. Everything listening here
# authenticates (ah-mcp's bearer token, Syncthing's device IDs, AirPlay), so
# this is defence in depth for public Wi-Fi rather than a fix for an open port.
# It filters per app, not per network, so it can't confine a service to NetBird.
#
# Signed apps are allowed automatically. Unsigned ones (Homebrew's netbird and
# syncthing, ah-mcp) ask once whether to accept incoming connections. A refusal
# costs little: netbird and syncthing also reach their peers by dialling out.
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
