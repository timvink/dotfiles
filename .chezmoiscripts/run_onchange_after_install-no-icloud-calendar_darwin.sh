#!/bin/bash
# iCloud Calendar off on this Mac: my calendars live in the homelab Nextcloud
# (install-nextcloud-calendar_darwin.sh), and the iCloud ones only cluttered
# the sidebar. Nothing in iCloud is deleted; the iPhone keeps them.
#
# A profile of its own, not a payload in the Nextcloud one, so changing this
# never reinstalls that account. Like that one, it needs one click in System
# Settings to install. Gated on
# includePrivate and darwin in .chezmoiignore.
set -euo pipefail

dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
profile="$dir/No iCloud Calendar.mobileconfig"
cat >"$profile" <<'EOF'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>PayloadDisplayName</key>
	<string>No iCloud Calendar</string>
	<key>PayloadIdentifier</key>
	<string>nl.timvink.no-icloud-calendar</string>
	<key>PayloadUUID</key>
	<string>8C7F0794-7289-4BAE-9A38-B03981CAB673</string>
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
			<string>com.apple.applicationaccess</string>
			<key>PayloadIdentifier</key>
			<string>nl.timvink.no-icloud-calendar.restrictions</string>
			<key>PayloadUUID</key>
			<string>D41E4A49-569C-4AC2-92EB-4D9352D146CF</string>
			<key>PayloadVersion</key>
			<integer>1</integer>
			<key>allowCloudCalendar</key>
			<false/>
		</dict>
	</array>
</dict>
</plist>
EOF
plutil -lint -s "$profile"

open "$profile"
sleep 5
echo "=== chezmoi: No iCloud Calendar profile opened; install it in System Settings > General > Device Management ==="
