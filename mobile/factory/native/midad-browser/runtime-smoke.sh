#!/usr/bin/env bash
set -euo pipefail
APP_ID="${1:-ai.midad.browser}"
APK_PATH="${2:-}"
mkdir -p dist
fail(){ echo "::error::$2"; exit 1; }
restore_network() {
  adb shell svc wifi enable >/dev/null 2>&1 || true
  adb shell svc data enable >/dev/null 2>&1 || true
}
offline_home_diagnostic() {
  echo "::group::offline-home diagnostic"
  adb shell dumpsys activity activities 2>&1 | tail -n 80 || true
  adb logcat -d -v time 2>&1 | grep -E "MIDAD_BROWSER|chromium|WebView|Capacitor" | tail -n 160 || true
  echo "::endgroup::"
}
trap restore_network EXIT
test -f "$APK_PATH" || fail "apk" "Browser APK missing"
adb get-state >/dev/null 2>&1 || fail "emulator" "Android emulator unavailable"
adb install -r "$APK_PATH" >/dev/null || fail "install" "APK install failed"
adb logcat -c
adb shell svc wifi disable >/dev/null 2>&1 || fail "offline-wifi" "Could not disable Wi-Fi for the offline test"
adb shell svc data disable >/dev/null 2>&1 || fail "offline-data" "Could not disable mobile data for the offline test"
adb shell monkey -p "$APP_ID" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || fail "launch" "Browser launcher failed"
for attempt in $(seq 1 20); do
  if adb logcat -d -s MIDAD_BROWSER:I | grep -Fq "LOCAL_HOME_LOADED"; then
    echo "MIDAD_BROWSER_OFFLINE_HOME_PASSED"
    break
  fi
  sleep 1
done
if ! adb logcat -d -s MIDAD_BROWSER:I | grep -Fq "LOCAL_HOME_LOADED"; then
  offline_home_diagnostic
  fail "offline-home" "Packaged MIDAD home did not load while network was disabled"
fi
adb shell am start -W -n "$APP_ID/ai.midad.browser.GeckoBrowserActivity" --ez midad.browser.gecko.smoke true >/dev/null || fail "geckoview-offline-launch" "GeckoView offline smoke activity failed to launch"
for attempt in $(seq 1 30); do
  if adb logcat -d -s MIDAD_BROWSER:I | grep -Fq "GECKOVIEW_PAGE_LOADED:android/assets/gecko-smoke.html"; then
    echo "MIDAD_BROWSER_GECKOVIEW_OFFLINE_SMOKE_PASSED"
    break
  fi
  sleep 1
done
if ! adb logcat -d -s MIDAD_BROWSER:I | grep -Fq "GECKOVIEW_PAGE_LOADED:android/assets/gecko-smoke.html"; then
  adb logcat -d -s MIDAD_BROWSER:I MIDAD_BROWSER:E || true
  fail "geckoview-offline" "GeckoView did not render the packaged offline smoke fixture"
fi
restore_network
trap - EXIT
adb shell pidof "$APP_ID" >/dev/null || fail "process" "Browser process did not remain alive"
adb shell am start -W -a android.intent.action.VIEW -d "https://example.com/" "$APP_ID" >/dev/null || fail "view-intent" "HTTPS VIEW intent failed"
EXTERNAL_NETWORK_SKIP=0
for attempt in $(seq 1 30); do
  if adb logcat -d -s MIDAD_BROWSER:I | grep -Fq "ONLINE_PAGE_LOADED:example.com"; then
    echo "MIDAD_BROWSER_ONLINE_PAGE_PASSED"
    break
  fi
  if adb logcat -d -s MIDAD_BROWSER:E | grep -Fq "ONLINE_MAIN_FRAME_ERROR:example.com:-2"; then
    echo "::warning::Android emulator DNS lookup is unavailable; external HTTPS verification is skipped, not passed."
    EXTERNAL_NETWORK_SKIP=1
    break
  fi
  if adb logcat -d -s MIDAD_BROWSER:E | grep -Fq "ONLINE_MAIN_FRAME_ERROR:example.com"; then
    adb logcat -d -s MIDAD_BROWSER:E || true
    fail "online-load" "HTTPS main-frame navigation failed for a reason other than emulator DNS unavailability"
  fi
  sleep 1
done
if [ "$EXTERNAL_NETWORK_SKIP" -eq 0 ] && ! adb logcat -d -s MIDAD_BROWSER:I | grep -Fq "ONLINE_PAGE_LOADED:example.com"; then
  adb logcat -d -s MIDAD_BROWSER:I MIDAD_BROWSER:E || true
  fail "online-load" "Browser did not report a completed HTTPS page load for example.com"
fi
if [ "$EXTERNAL_NETWORK_SKIP" -eq 0 ]; then
  adb shell am start -W -n "$APP_ID/ai.midad.browser.GeckoBrowserActivity" --es midad.browser.gecko.initial_url "https://example.com/" >/dev/null || fail "geckoview-launch" "GeckoView browser activity failed to launch"
  for attempt in $(seq 1 30); do
    if adb logcat -d -s MIDAD_BROWSER:I | grep -Fq "GECKOVIEW_PAGE_LOADED:example.com"; then
      echo "MIDAD_BROWSER_GECKOVIEW_ONLINE_PAGE_PASSED"
      break
    fi
    if adb logcat -d -s MIDAD_BROWSER:E | grep -Fq "GECKOVIEW_PAGE_FAILED:example.com"; then
      adb logcat -d -s MIDAD_BROWSER:I MIDAD_BROWSER:E || true
      fail "geckoview-online-load" "GeckoView did not complete HTTPS navigation to example.com"
    fi
    sleep 1
  done
  if ! adb logcat -d -s MIDAD_BROWSER:I | grep -Fq "GECKOVIEW_PAGE_LOADED:example.com"; then
    adb logcat -d -s MIDAD_BROWSER:I MIDAD_BROWSER:E || true
    fail "geckoview-online-load" "GeckoView did not report a completed HTTPS page load for example.com"
  fi
else
  echo "MIDAD_BROWSER_GECKOVIEW_EXTERNAL_NETWORK_CHECK_SKIPPED"
fi
FOREGROUND="$(adb shell dumpsys activity activities | grep -E 'mResumedActivity|topResumedActivity' | grep -F "$APP_ID" | head -n 1 || true)"
test -n "$FOREGROUND" || fail "foreground" "Browser activity is not foreground after VIEW intent"
if [ "$EXTERNAL_NETWORK_SKIP" -eq 1 ]; then
  echo "MIDAD_BROWSER_ANDROID_SMOKE_PARTIAL_PASSED"
else
  echo "MIDAD_BROWSER_ANDROID_SMOKE_PASSED"
fi
