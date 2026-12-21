#!/bin/bash
# Apple Calendar on the homelab Nextcloud, as a configuration profile: the only
# declarative way to add an Internet Account. macOS refuses to install profiles
# from the command line without MDM, so this opens the profile and one click in
# System Settings installs it; re-opening an edited profile replaces the
# installed one (same PayloadIdentifier). Gated on includePrivate and darwin in
# .chezmoiignore.
#
# The app password is Calendar's own ("Apple Calendar (macOS)" in Nextcloud),
# read from the vault at run time so it never lands in this repo or in
# chezmoi's state. The profile only exists for a few seconds: macOS keeps its
# own pending copy once it is opened.
#
# Only VEVENT collections show in Calendar. The same account also offers the
# TodoTim lists (VTODO) to Reminders; the payload has no key to turn that off.
set -euo pipefail

ITEM='Nextcloud Apple Calendar app password (homelab)'
HOST=nextcloud.home.timvink.nl
USER_NAME=timvink

password=$(rbw get "$ITEM" "$USER_NAME") || {
	echo "install-nextcloud-calendar: vault locked or item missing; run 'rbw unlock' and 'chezmoi apply' again" >&2
	exit 1
}
# Nextcloud app passwords are alphanumeric; anything else would need XML escaping.
[[ $password =~ ^[A-Za-z0-9-]+$ ]] || { echo "install-nextcloud-calendar: unexpected characters in app password" >&2; exit 1; }

dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
profile="$dir/Nextcloud calendar.mobileconfig"
(umask 077 && cat >"$profile" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>PayloadDisplayName</key>
	<string>Nextcloud calendar (homelab)</string>
	<key>PayloadIdentifier</key>
	<string>nl.timvink.nextcloud-calendar</string>
	<key>PayloadUUID</key>
	<string>EAF51C94-7DD3-4032-84CC-F0AF6B11F78E</string>
	<key>PayloadType</key>
	<string>Configuration</string>
	<key>PayloadScope</key>
	<string>User</string>
	<key>PayloadVersion</key>
	<integer>1</integer>
	<key>PayloadContent</key>
	<array>
		<dict>
			<key>PayloadType</key>
			<string>com.apple.caldav.account</string>
			<key>PayloadIdentifier</key>
			<string>nl.timvink.nextcloud-calendar.caldav</string>
			<key>PayloadUUID</key>
			<string>30460BDC-9185-44F5-A7C1-486D67F28A27</string>
			<key>PayloadVersion</key>
			<integer>1</integer>
			<key>CalDAVAccountDescription</key>
			<string>Nextcloud</string>
			<key>CalDAVHostName</key>
			<string>$HOST</string>
			<key>CalDAVPort</key>
			<integer>443</integer>
			<key>CalDAVUseSSL</key>
			<true/>
			<key>CalDAVUsername</key>
			<string>$USER_NAME</string>
			<key>CalDAVPassword</key>
			<string>$password</string>
			<key>CalDAVPrincipalURL</key>
			<string>https://$HOST/remote.php/dav/principals/users/$USER_NAME/</string>
		</dict>
	</array>
</dict>
</plist>
EOF
)
unset password
plutil -lint -s "$profile"

open "$profile"
sleep 5
echo "=== chezmoi: Nextcloud calendar profile opened; install it in System Settings > General > Device Management ==="
