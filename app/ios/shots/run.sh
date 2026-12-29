#!/usr/bin/env bash
# Opens the compiled app in the iPhone simulator and photographs it. Run from the repository root on a Mac; app/App.tgz and data/out must exist.
set -euo pipefail
mkdir -p shots && tar -xzf app/App.tgz -C shots
APP=shots/App.app
# only in this copy: the local data server is plain http, and tour.js taps through the screens
/usr/libexec/PlistBuddy -c "Add :NSAppTransportSecurity dict" -c "Add :NSAppTransportSecurity:NSAllowsLocalNetworking bool true" "$APP/Info.plist"
cp app/ios/shots/tour.js "$APP/public/tour.js"
sed -i '' 's#</body>#<script src="tour.js"></script></body>#' "$APP/public/index.html"
grep -c tour.js "$APP/public/index.html"
codesign --force --sign - --entitlements app/ios/App/SunWidget/SunWidget.entitlements "$APP/PlugIns/SunWidget.appex"
codesign --force --sign - --entitlements app/ios/App/App/App.entitlements "$APP"

PHONE=$(xcrun simctl list devices available -j | python3 -c "
import json, re, sys
found = [(r, int(m[1]), d['udid']) for r, ds in json.load(sys.stdin)['devices'].items() if '.iOS-${1:-}' in r for d in ds if (m := re.fullmatch(r'iPhone (\d+) Pro', d['name']))]
print(max(found)[2])")
xcrun simctl list devices | grep "$PHONE"
xcrun simctl boot "$PHONE"
xcrun simctl bootstatus "$PHONE" -b
open -a Simulator --args -CurrentDeviceUDID "$PHONE" || true
xcrun simctl location "$PHONE" set 39.97964,32.66277   # İstanbul Yolu station, Ankara
xcrun simctl install "$PHONE" "$APP"
xcrun simctl privacy "$PHONE" grant location app.clearspot
xcrun simctl status_bar "$PHONE" override --batteryState charged --batteryLevel 100 --cellularBars 4 --wifiBars 3 || true

node app/ios/shots/server.mjs data/out shots "$PHONE" &
SERVER=$!
finish() {
  kill "$SERVER" 2>/dev/null || true
  xcrun simctl spawn "$PHONE" log show --last 10m --predicate 'process == "App"' --style compact > shots/app.log 2>/dev/null || true
  rm -rf shots/App.app
}
trap finish EXIT
sleep 1
# does this simulator draw at all? the same frame count on an empty page in Safari
cp app/ios/shots/empty.html data/out/empty.html
xcrun simctl openurl "$PHONE" http://localhost:8787/empty.html && sleep 25
xcrun simctl terminate "$PHONE" com.apple.mobilesafari || true
if [ -f app/ios/shots/parts.sh ]; then . app/ios/shots/parts.sh; exit 0; fi
xcrun simctl launch "$PHONE" app.clearspot -AppleLanguages "(tr-TR)" -AppleLocale tr_TR
gone=0
END=$(($(date +%s) + 540))
while [ "$(date +%s)" -lt "$END" ]; do
  [ -f shots/done ] && break
  [ -f shots/stuck ] && { echo "the phone draws nothing after its first picture"; break; }
  if xcrun simctl spawn "$PHONE" launchctl list 2>/dev/null | grep -q app.clearspot; then gone=0; else gone=$((gone + 1)); fi
  [ "$gone" -ge 5 ] && { echo "the app closed by itself"; break; }
  sleep 3
done
xcrun simctl io "$PHONE" screenshot shots/99-last.png
ls -la shots
xcrun simctl spawn "$PHONE" log show --last 5m --predicate 'process == "App" AND eventMessage CONTAINS "Terminating app"' --style compact | cut -c1-300
[ -f shots/done ] || { echo "the tour did not finish"; exit 1; }
