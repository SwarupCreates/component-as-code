# Android tablet build

## Nightly.10 prepublication evidence

The signed local x86_64 candidate upgraded Android 15 emulator build 200009 to 200010 offline and retained text, imported SVG and rectangle. Local ARM64 and x86_64 signing used the original certificate and both passed v2/v3 checks. Physical ARM64 upgrade remains pending. The protected release stopped before signing. Use Nightly.9 for public downloads.

## APP-ANDROID-02

Choose arm64.apk on a compatible ARM64 device or x86_64.apk on an x86_64 emulator from [GitHub Releases](https://github.com/SwarupCreates/component-as-code/releases). Check MOBILE-SHA256SUMS.txt and use apksigner verify --verbose --print-certs. The release certificate SHA-256 must equal 1b26c835c6749904332747c05af0525618bdd90aff8142b6b03798b6d88be421. Open the APK and confirm Update. Cancel on a signature mismatch. Never uninstall to resolve it.

Nightly.10 adds Settings discovery. Release builds set CAC_ANDROID_ABI from the build matrix. For local Android builds export arm64 or x86_64 in that variable before building the matching single ABI. Unknown ABI offers no package. Use Stable or explicitly opt into Nightly. A tap opens the fixed GitHub download in the system browser. No silent install or permission requests from CAC. Android checks update signing continuity. CAC does not read the externally downloaded bytes. Native download verification and installer handoff remain deferred. Nightly.9 users must install the first upgrade manually.

Nightly.9 published Android release APKs from [mobile run 51627212717](https://github.com/SwarupCreates/component-as-code/actions/runs/51627212717) (`1c4b01b`) passed local v2/v3 signing (`1b26c835...`), `zipalign`, and `MOBILE-SHA256SUMS.txt` verification, and are attached to the `v0.2.0-nightly.9` prerelease. The signed `x86_64` APK (`versionCode=200009`) installed over Nightly.8 (`200008`) on the `CAC_Test35` Android 15 emulator and launched offline with saved Playground text, rectangle, and SVG intact. Nightly.8 Android release candidates from mobile run 51443789996 remain unpublished. Earlier checks on the same Nightly.8 source tree exercised keyboard input, orientation changes, WOFF2 and SVG import, Preview, standalone TSX and identical zipped component bytes. UI Automator injected two-pointer gestures on the emulator and the zoom display changed from 100% to 226%. No physical Android acceptance.

Use Node 22, npm ci, stable Rust, JDK 21, Android command-line tools in ANDROID_HOME/cmdline-tools/latest and a clean checkout. Put JAVA_HOME/bin, cmdline-tools/latest/bin and platform-tools on PATH. PowerShell 7 commands after accepting the [SDK terms](https://developer.android.com/studio/terms) for these packages

```powershell
sdkmanager.bat "platform-tools" "platforms;android-36" "build-tools;36.0.0" "build-tools;35.0.0" "ndk;27.2.12479018"
$env:NDK_HOME="$env:ANDROID_HOME/ndk/27.2.12479018"
rustup target add aarch64-linux-android
npm ci
npm run prepare:android
npm run apk
$apk=(Get-ChildItem src-tauri/gen/android/app/build/outputs/apk/universal/release -Filter '*unsigned.apk').FullName
./scripts/sign-android.ps1 -Apk $apk
```

Only the original signing custodian should produce updates. The signing certificate is pinned. The signing script cannot create or replace the existing identity. The script uses a user-only directory at ~/.cac-android with PKCS12 and Windows DPAPI password. Back up the key and recoverable password separately in encrypted storage before distribution. DPAPI alone cannot restore on another account. Never share these with web, Windows OTA or build CI. Compare the public certificate fingerprint to the previously trusted one, check the adjacent SHA-256 file and use apksigner verify --verbose --print-certs. Release output lives under mobile-output/android/CAC-<version>-arm64.apk.

Install on an authorized ARM64 tablet with a current Android System WebView using adb devices then adb -s SERIAL install -r PATH_TO_APK. Alternatively open the APK in Files, grant that source temporary installation permission and revoke afterward. Use the same identifier, key and increasing versionCode for updates. Never uninstall to fix a signature mismatch. Local data is app-private and uninstall can destroy projects. Export before updating. No Windows OTA. Version slots are major × 100000000 + minor × 100000 + patch × 1000 + Nightly number (stable 999). Refuse overflow. The prepared Gradle project owns this mapping. Re-run preparation in a fresh checkout after template changes. SDK 36 uses AGP 8.11.1, AndroidX and checksum-pinned Gradle 8.14.3. If Gradle times out, check network access to services.gradle.org, Maven Central and Google Maven.

If the system photo picker opens for SVG, use its overflow menu → Browse to select the file. Local WOFF2 metadata can be limited. Keep release shrinking disabled because the Tauri plugin manager uses Jackson enum reflection. Preserve the npm tauri script for Gradle callbacks.

For emulator testing install emulator and system-images;android-35;default;x86_64 with sdkmanager, create a pixel_tablet AVD with avdmanager, start emulator -avd NAME and add rustup target add x86_64-linux-android. Replace npm run apk with npx tauri android build --ci --apk --target x86_64. Use separate output folders for each ABI and verify native-code with aapt dump badging.
