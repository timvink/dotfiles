#!/bin/sh

# Homebrew 6 turned "ask mode" on by default: `brew install` prints its plan and
# then blocks on "Do you want to proceed? [y/n]" whenever the plan pulls in
# dependencies or dependents beyond what was named. That makes an unattended
# setup script sit there waiting for keystrokes -- once per install call. Brew
# skips the prompt when there is no TTY, so this only bites when `chezmoi apply`
# is run from a real terminal, which is the normal case.
#
# HOMEBREW_NO_ASK disables ask mode without changing what brew actually does.
# Deliberately NOT HOMEBREW_NO_INSTALLED_DEPENDENTS_CHECK (which brew's own hint
# suggests): that silences the prompt by *skipping* the dependent upgrades and
# broken-linkage repairs, leaving the machine subtly stale.
export HOMEBREW_NO_ASK=1
# Drop the "Hide these hints with..." advice blocks from the log.
export HOMEBREW_NO_ENV_HINTS=1
# Homebrew 7 lists every package an auto-update refreshed. Useful interactively,
# pure noise in an unattended apply log; this keeps the "updated" line only.
export HOMEBREW_AUTO_UPDATE_QUIET=1

echo "Setting up environment for macOS..."


# Install Homebrew if not installed
if ! command -v brew &> /dev/null
then
    echo "Homebrew not found. Installing Homebrew..."
    /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
else
    echo "Homebrew found. Skipping installation."
fi

# Always update Homebrew for latest casks and formulae
echo "Updating Homebrew..."
brew update

# Cask programs
CASKS=(
    obsidian # notes; vault synced by run_onchange_after_setup-syncthing.sh.tmpl
    rectangle
    spotify
    font-roboto
    font-fira-code
    font-powerline-symbols
    font-hack-nerd-font
    font-3270-nerd-font
    font-caskaydia-mono-nerd-font
    font-jetbrains-mono-nerd-font
    font-iosevka-nerd-font # default terminal font; https://typeof.net/Iosevka/
    firefox
    # codex is deliberately NOT here — it moved to the npm build in
    # run_onchange_setup_packages_darwin.sh. See the comment there.
    handy
    nextcloud
    ghostty
    netbirdio/tap/netbird-ui
    signal
    whatsapp
    element # Matrix client
    # Herdr desktop app (herdr.dev), not the `herdr` TUI formula. The app
    # offers to install herdr-core (`hc`) on first launch and keeps it current.
    herdr-app
)

# Trust the netbird tap so brew loads its (third-party) cask/formula
# definitions without an interactive prompt. Required for the netbird-ui
# cask below, and stops later `brew` runs from refusing to load the tap.
brew trust netbirdio/tap

# `brew list --cask` answers from Homebrew's receipts alone, so a cask whose app
# has since been dragged to the Trash still reports as installed -- the loop below
# skips it and the CASKS list quietly stops meaning anything. (CodexBar, since
# removed from this setup, vanished exactly that way and no amount of `chezmoi
# apply` brought it back.) Homebrew keeps a Caskroom symlink pointing at wherever
# the app really lives, so a deleted app leaves a dangling one: resolve it and
# treat "installed but gone" as missing.
#
# The .app check alone is not enough. A receipt can outlive the staged files
# entirely, leaving .../Caskroom/<name>/ with nothing in it but .metadata/ and no
# version directory at all -- which is how netbird-ui sat broken for weeks, since
# listing no *.app made it indistinguishable from a font cask and it passed. So
# also require at least one artifact outside .metadata/. Casks that stage
# something other than an .app (fonts, netbird-ui's netbird_ui_darwin binary)
# still pass on that count alone.
cask_artifacts_intact() {
    staged=0
    while IFS= read -r artifact; do
        # The empty case is the heredoc's own trailing newline when brew listed
        # nothing at all, which is itself a cask with no staged artifacts.
        case "$artifact" in
            "" | */.metadata/*) continue ;;
        esac
        staged=1
        case "$artifact" in
            *.app) [ -e "$artifact" ] || return 1 ;;
        esac
    done <<EOF
$(brew list --cask "$1" 2>/dev/null)
EOF
    [ "$staged" -eq 1 ]
}

echo "Installing cask apps..."
for cask in "${CASKS[@]}"; do
    cask_name="${cask##*/}"  # strip tap prefix (e.g. netbirdio/tap/netbird-ui -> netbird-ui)
    if ! brew list --cask "$cask_name" &>/dev/null 2>&1; then
        # --adopt takes ownership of an app that is already in /Applications but
        # was NOT installed by brew (installed by hand, or by the app's own
        # updater). Without it brew aborts the whole script with "It seems there
        # is already an App at '/Applications/<X>.app'", which is how a single
        # hand-installed app blocks every later step of `chezmoi apply`.
        brew install --cask --adopt "$cask"
    elif cask_artifacts_intact "$cask_name"; then
        echo "Already installed, skipping: $cask_name"
    else
        # Receipt says installed, app says otherwise. `brew install` would just
        # print "already installed" and change nothing, so this needs reinstall.
        echo "Installed but app is missing, reinstalling: $cask_name"
        brew reinstall --cask "$cask"
    fi
done


echo "Configuring OSX..."

# Hold a key to repeat it instead of popping the accent/diacritic picker, so
# holding hjkl scrolls (vim) instead of offering ĵ. Takes effect after
# logout/restart.
defaults write -g ApplePressAndHoldEnabled -bool false

# Fast key repeat, matching Omarchy (Hyprland repeat_rate 40/s, repeat_delay
# 250 ms) so held Backspace and arrows feel the same on both. Both values are
# in units of 15 ms: KeyRepeat 2 = 30 ms (~33/s; 1 would be 66/s), and
# InitialKeyRepeat 17 = 255 ms. Both go below System Settings' slider range.
# Takes effect after logout/restart.
defaults write -g KeyRepeat -int 2
defaults write -g InitialKeyRepeat -int 17

# Show filename extensions by default
defaults write NSGlobalDomain AppleShowAllExtensions -bool true

# Make sure to not get those annoying .DS_Store files everywhere
defaults write com.apple.desktopservices DSDontWriteNetworkStores -bool true
defaults write com.apple.desktopservices DSDontWriteUSBStores -bool true

# Show hidden files by default
defaults write com.apple.Finder AppleShowAllFiles true

# Open new Finder windows in ~/Downloads instead of "Recents".
# PfLo = "Other" location; NewWindowTargetPath points it at the folder.
defaults write com.apple.finder NewWindowTarget -string "PfLo"
defaults write com.apple.finder NewWindowTargetPath -string "file://${HOME}/Downloads/"
killall Finder 2>/dev/null || true

# Calendar: no Birthdays calendar from the Mac's Contacts; the homelab
# Nextcloud's birthday calendar ("Verjaardagen") has them. The sidebar's
# unchecked calendars (Holidays, Siri Suggestions, Scheduled Reminders) are kept in
# com.apple.iCal DisabledCalendars by per-Mac calendar UIDs, so they can't be
# carried to another Mac from here.
defaults write com.apple.iCal "display birthdays calendar" -bool false

# Disable window animations and Get Info animations
defaults write -g NSAutomaticWindowAnimationsEnabled -bool false

# Menu bar: pack more status icons into the bar.
# macOS has no "max icons" knob — when the focused app needs room for its menu
# titles it just hides the right-most menu-bar extras. The only native lever
# that lets MORE icons fit is shrinking the per-icon spacing/padding (each
# defaults to ~16pt). Lower = tighter = more icons fit before macOS hides them.
# These two keys only take effect when written to the *per-host* global domain
# (ByHost), hence -currentHost. Raise toward 16 to loosen; ~6 is about as tight
# as stays comfortable.
defaults -currentHost write -globalDomain NSStatusItemSpacing -int 8
defaults -currentHost write -globalDomain NSStatusItemSelectionPadding -int 6
# Repaint the menu bar now; a full logout/login guarantees it everywhere.
killall SystemUIServer 2>/dev/null || true
killall ControlCenter 2>/dev/null || true

# Install netbird service for VPN Mesh access. Guard on the LaunchDaemon plist
# instead of `sudo launchctl list`: the plist is world-readable, so an already
# configured machine needs no sudo at all and `chezmoi apply` runs to completion
# non-interactively. Previously every apply hit sudo here and aborted the script
# whenever it could not prompt for a password. Only a first-time install asks.
if [ ! -f /Library/LaunchDaemons/netbird.plist ]; then
    sudo netbird service install
    sudo netbird service start
fi
# netbird up # run this once to login