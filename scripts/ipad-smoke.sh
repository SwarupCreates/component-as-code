#!/bin/bash
set -euo pipefail
build=$(node scripts/mobile-version.mjs --print-code)
version=$(node -p 'require("./package.json").version')
image="$PWD/mobile-output/ipad-simulator.png"
cd "$CAC_IPAD_PROJECT"
id=$(xcrun simctl list devices available -j | python3 -c 'import json,sys;print(next(d["udid"] for version,devices in json.load(sys.stdin)["devices"].items() if ".iOS-" in version for d in devices if "iPad" in d["name"]))')
xcrun simctl boot "$id" || xcrun simctl bootstatus "$id"
xcodebuild -project CAC.xcodeproj -scheme CAC -configuration Release -sdk iphonesimulator -destination "id=$id" -derivedDataPath Sim MARKETING_VERSION="${version%%-*}" CURRENT_PROJECT_VERSION="$build" build
xcrun simctl bootstatus "$id" -b
xcrun simctl install "$id" Sim/Build/Products/Release-iphonesimulator/CAC.app
xcrun simctl launch "$id" com.swarupcreates.componentascode
sleep 24
xcrun simctl io "$id" screenshot "$image"
xcrun simctl spawn "$id" log show --last 2m --predicate 'process == "CAC" AND eventMessage CONTAINS "CAC editor"' > boot.log
cat boot.log
grep -q 'CAC editor mounted' boot.log
