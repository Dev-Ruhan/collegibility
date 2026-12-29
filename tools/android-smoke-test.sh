#!/usr/bin/env bash
# Runs in GitHub's Android build. Opens the store version on a virtual phone and checks that it really works.
set -euo pipefail
APK=mobile/android/app/build/outputs/apk/release/app-release.apk
PKG=com.collegibility.app
screen() { adb exec-out uiautomator dump /dev/tty 2>/dev/null || true; }
wait_for() { for _ in $(seq 1 30); do if screen | grep -q "$1"; then echo "PASS  screen shows: $1"; return 0; fi; sleep 2; done; echo "FAIL  never saw: $1"; screen | head -c 3000; adb logcat -d | grep -iE "AndroidRuntime|chromium|Capacitor" | tail -40; adb exec-out screencap -p > android-failed.png; exit 1; }
# "x y" of the middle of a button, or nothing unless it is fully on screen and clear of the bottom bar
spot() { screen | grep -oE "(text|content-desc)=\"$1\"[^>]*bounds=\"\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]\"" | grep -oE '\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]' | tr -c '0-9\n' ' ' | awk -v max="$2" '$4 - $2 > 40 && $4 <= max { print int(($1 + $3) / 2), int(($2 + $4) / 2); exit }'; }
tap() { local b; b=$(spot "$1" 9999); [ -n "$b" ] || { echo "FAIL  no button: $1"; exit 1; }; adb shell input tap $b; }
scroll_to() { for _ in $(seq 1 12); do SPOT=$(spot "$1" 2050); if [ -n "$SPOT" ]; then echo "PASS  found by scrolling: $1"; return 0; fi; adb shell input swipe 540 1500 540 900 400; sleep 1; done; echo "FAIL  never found: $1"; screen | head -c 3000; adb exec-out screencap -p > android-failed.png; exit 1; }
adb shell wm dismiss-keyguard || true
# The virtual phone's own apps sometimes freeze and cover the screen with a message. Freezes of this app are still caught below.
adb shell settings put global hide_error_dialogs 1
adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null 2>&1 || true
adb install -r "$APK"
adb logcat -c
adb shell am start -W -n $PKG/.MainActivity
wait_for "Home state"
sleep 3; adb exec-out screencap -p > android-1-start.png
tap Scores; wait_for "Import a score report"
adb exec-out screencap -p > android-2-scores.png
scroll_to "Add a sitting"; adb shell input tap $SPOT; sleep 2; scroll_to "Remove this sitting"
# Close the app completely; the new row must still be there afterwards (tests saving in the store version).
adb shell am force-stop $PKG; adb shell am start -W -n $PKG/.MainActivity
wait_for "Import a score report"; scroll_to "Remove this sitting"
echo "PASS  data survives closing the app"
adb shell input keyevent KEYCODE_BACK; sleep 2
# Only count crashes of this app: the screen-reading tool used above sometimes crashes by itself.
if adb logcat -d | grep -E "AndroidRuntime: Process: $PKG|ANR in $PKG"; then echo "FAIL  the app crashed"; adb logcat -d | grep -A25 "Process: $PKG"; exit 1; fi
echo "ALL PHONE CHECKS PASSED"
