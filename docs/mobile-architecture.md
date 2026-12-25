# Tablet shells

## APP-MOBILE-01 boundaries

Vite injects platform, ABI, version and shell mode. Native builds exclude the web promotion and Pages reload control. Only Windows creates the signed OTA adapter. Mobile uses the common asynchronous release controller with a platform filename resolver and a separate notification flag. An available mobile link never enters verified Windows installation state. Only matching GitHub releases with revision and checksums qualify. Explicit Nightly opt-in persists locally. Mobile links use the existing HTTPS bridge after a tap. Metadata failure leaves editing available.

Local artwork and IndexedDB font stores retain their existing origin. The iPad private scheme serves the fixed entry directly from Bundle, with hashed scripts, canonicalized secondary assets and no remote bootstrap. Preserve identifier, origin and signing team. Android keeps the Tauri activity, insets and system document picker. No new native privileges.

Run scripts/check-tablet.mjs after the relevant build. Set CAC_TEST_ASSET to x86_64.apk for Android with CAC_ANDROID_ABI=x86_64, or ipad-unsigned.ipa after the iPad build and scripts/ipad-html.mjs. Includes mocked discovery, channel persistence, touch, pinch, rotation and reload. Browser fixtures do not prove native file pickers or device behavior.

Physical checklist: cold launch offline, create and drag with touch and Pencil, pan and pinch, resize and rotate, scroll the inspector with popovers, type with the keyboard, test undo/redo, connect variants, preview variable text and effects, import a font and SVG, export code, background and resume, rotate twice, restart and renew in place. Compare artwork, font and preferences before and after.

APP-02A/B and APP-03A share the Vite production editor, document, Preview renderer, localStorage and IndexedDB. Build one platform per checkout at a time because both emit dist-mobile. The mobile build flag hides desktop promotions, web deployment controls and Windows updates. Page hiding flushes pending document edits. Pointer handlers retain one-pointer editing. Two touches zoom about their midpoint and translate in Design outside pen and point editing. Tilt and pressure have no new semantics.

Android uses Tauri 2, local HTTPS, a version-only capability and the system WebView. Windows commands, updater and opener dependencies stay behind cfg(windows). iPad uses a small Swift WebKit host because the Windows machine lacks an iOS SDK, Swift, xtool and USB forwarding. The macOS runner uses the Xcode SDK. The custom cac://localhost origin serves bundled Web files under a checked root with the editor CSP and a hashed theme initializer. Both retain platform-private persistent storage. Projects do not automatically sync between shells.

Use system file inputs for fonts and SVG. Only the local main frame may request clipboard write, an external HTTPS URL or source/ZIP export (50 MiB before encoding). Android uses Storage Access Framework and iPad uses a temporary share sheet. No arbitrary filesystem access, remote editor, native code preview harness or Windows installation permissions. Large files incur base64 overhead. Handoff to a picker does not confirm the user saved the file. Keep manual updates until protected mobile distribution is approved.

See [Android](android.md) and [iPadOS](ipados.md). Test in airplane mode, rotate, draw and resize, pan and pinch, type and dismiss the keyboard, import SVG and a licensed font, Preview, export source and ZIP, background, force-stop and reopen. Check stylus, connectors, menus, scrolling and project persistence on actual hardware separately.
