---
name: tablets
description: Connect to and manage Adam’s and Noam’s Android tablets over wireless ADB, including child profile checks, Google Play installs and verifying app sign-ins.
---

# Family tablets

Use the homelab on home Wi-Fi. Read **Kids’ tablets** in
`/media/storage/private/timvink-homelab/SETUP.md` for current device serials,
profiles, account names and Immich settings. Both devices have the same model
and child user ID. A USB phone may also be connected.

## Connect and verify

- Start with `adb devices -l`. Target each command with `adb -s "$tablet"`
  where `tablet` is the current transport address. For a disconnected device
  look for its serial in `adb mdns services`. If empty, run
  `uv run scripts/discover.py SERIAL` relative to this skill. It lists
  candidate connection addresses on the home LAN. Use `adb connect IP:PORT`.
- If pairing is needed, use Wireless debugging in Tim’s profile. Enter the
  one-time code through stdin to `adb pair IP:PAIRING_PORT`. Use the separate
  **IP address & port** on the main screen to connect. Ports can change
  when profiles switch. Never record the code in files or logs.
- Before acting, compare `adb -s "$tablet" shell getprop ro.serialno` with
  the inventory. Check `shell pm list users` and `shell am get-current-user`
  on that transport. Repeat after reconnects. Stop on any mismatch.

## Work in the intended profile

Android can deny shell app launches, package queries and user switching for
a child. Use the normal on-screen profile switcher and Google Play UI. A
parent handles Family Link approvals and device unlocks. Leave restrictions
intact.

If UI automation returns a null root, inspect the current screen with
`adb -s "$tablet" exec-out screencap -p` and use targeted `shell input tap`.
Recheck orientation and dialogs before each step. Avoid capturing secrets,
unrelated content or a parent's approval flow.

For sign-ins use the vault skill. Verify the app, server, account and focused
password field first. Keep passwords out of command arguments, output and
screenshots. For an alphanumeric vault password, pipe a shell builtin's
formatted input to `adb -s "$tablet" shell -T` with tracing off. Leave password
saving and device photo backup off unless requested.

Verify the result inside the app under the correct profile. Disconnect only
the targeted transport when finished and follow the wireless debugging
cleanup guidance in the inventory.
