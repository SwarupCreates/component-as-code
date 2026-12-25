#!/bin/bash
set -euo pipefail
npm run build:ipad-ui
node scripts/ipad-html.mjs
build=$(node scripts/mobile-version.mjs --print-code)
version=$(node -p 'require("./package.json").version')
out="$PWD/mobile-output/ipad"
mkdir -p "$out"
work=$(mktemp -d)
cp -R mobile/ipados/. "$work/"
cp -R dist-mobile "$work/Web"
icons="$work/CAC/Assets.xcassets/AppIcon.appiconset"
mkdir -p "$icons"
sips -z 1024 1024 src-tauri/icons/icon.png --out "$icons/Icon.png"
echo '{"info":{"author":"xcode","version":1}}' > "$icons/../Contents.json"
echo '{"images":[{"filename":"Icon.png","idiom":"universal","platform":"ios","size":"1024x1024"}],"info":{"author":"xcode","version":1}}' > "$icons/Contents.json"
cd "$work"
xcodegen generate
if [[ -n "${GITHUB_ENV:-}" ]]; then echo "CAC_IPAD_PROJECT=$work" >> "$GITHUB_ENV"; fi
echo "Personal signing project: $work/CAC.xcodeproj"
xcodebuild -project CAC.xcodeproj -scheme CAC -configuration Release -destination 'generic/platform=iOS' -derivedDataPath Derived CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO MARKETING_VERSION="${version%%-*}" CURRENT_PROJECT_VERSION="$build" build
mkdir Payload
app=Payload/CAC.app
ditto Derived/Build/Products/Release-iphoneos/CAC.app "$app"
lipo "$app/CAC" -verify_arch arm64
test -s "$app/Web/index.html"
test ! -e "$app/embedded.mobileprovision"
if codesign --verify "$app" 2>/dev/null; then exit 1; fi
ditto -c -k --keepParent Payload "$out/CAC-$version-ipad-unsigned.ipa"
cd "$out"
shasum -a 256 *.ipa > SHA256SUMS
