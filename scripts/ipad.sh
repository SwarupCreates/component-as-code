#!/bin/bash
set -euo pipefail
npm run build:ipad-ui
node --input-type=module <<'JS'
import fs from 'node:fs';
import {createHash} from 'node:crypto';
const file='dist-mobile/index.html';
const html=fs.readFileSync(file,'utf8');
const hash=createHash('sha256').update(html.match(/<script data-cac-theme-init>(.*?)<\/script>/s)[1]).digest('base64');
const policy=JSON.parse(fs.readFileSync('src-tauri/tauri.conf.json')).app.security.csp.replace("script-src 'self'", "script-src 'self' 'sha256-"+hash+"'");
fs.writeFileSync(file,html.replace('<head>', '<head><meta http-equiv="Content-Security-Policy" content="'+policy+'">'));
JS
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
echo "Personal signing project: $work/CAC.xcodeproj"
xcodebuild -project CAC.xcodeproj -scheme CAC -configuration Release -destination 'generic/platform=iOS' -derivedDataPath Derived CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO MARKETING_VERSION="${version%%-*}" CURRENT_PROJECT_VERSION="${version##*.}" build
mkdir Payload
app=Payload/CAC.app
ditto Derived/Build/Products/Release-iphoneos/CAC.app "$app"
lipo -verify_arch arm64 "$app/CAC"
test -s "$app/Web/index.html"
test ! -e "$app/embedded.mobileprovision"
if codesign --verify "$app" 2>/dev/null; then exit 1; fi
ditto -c -k --keepParent Payload "$out/CAC-$version-ipad-unsigned.ipa"
cd "$out"
shasum -a 256 *.ipa > SHA256SUMS
