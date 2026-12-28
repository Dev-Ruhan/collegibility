#!/usr/bin/env bash
# Runs in GitHub's Android build. Opens the store version on a virtual phone and checks that it really works.
set -euo pipefail
APK=mobile/android/app/build/outputs/apk/release/app-release.apk
PKG=com.collegibility.app
screen() { adb exec-out uiautomator dump /dev/tty 2>/dev/null || true; }
wait_for() { for _ in $(seq 1 30); do if screen | grep -q "$1"; then echo "PASS  screen shows: $1"; return 0; fi; sleep 2; done; echo "FAIL  never saw: $1"; screen | head -c 3000; adb logcat -d | grep -iE "AndroidRuntime|chromium|Capacitor" | tail -40; adb exec-out screencap -p > android-failed.png; exit 1; }
tap() { local b; b=$(screen | grep -oE "(text|content-desc)=\"$1\"[^>]*bounds=\"\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]\"" | tail -1 | grep -oE '\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]' | tr -c '0-9\n' ' '); [ -n "$b" ] || { echo "FAIL  no button: $1"; exit 1; }; set -- $b; adb shell input tap $((($1 + $3) / 2)) $((($2 + $4) / 2)); }
adb shell wm dismiss-keyguard || true
adb install -r "$APK"
adb logcat -c
adb shell am start -W -n $PKG/.MainActivity
wait_for "Home state"
sleep 3; adb exec-out screencap -p > android-1-start.png
tap Scores; wait_for "Add a sitting"
adb exec-out screencap -p > android-2-scores.png
tap "Add a sitting"; wait_for "Remove this sitting"; sleep 1
# Close the app completely; the new row must still be there afterwards (tests saving in the store version).
adb shell am force-stop $PKG; adb shell am start -W -n $PKG/.MainActivity
wait_for "Remove this sitting"
echo "PASS  data survives closing the app"
adb shell input keyevent KEYCODE_BACK; sleep 2
# Only count crashes of this app: the screen-reading tool used above sometimes crashes by itself.
if adb logcat -d | grep -E "AndroidRuntime: Process: $PKG|ANR in $PKG"; then echo "FAIL  the app crashed"; adb logcat -d | grep -A25 "Process: $PKG"; exit 1; fi
echo "ALL PHONE CHECKS PASSED"
