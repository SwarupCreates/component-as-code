# Component as Code

## 0.2.0-nightly.11 — Tablet update discovery and coordinated packaging

- Mobile Settings offers Stable and opt-in Nightly discovery. Android opens the matching APK download for user-confirmed installation. iPadOS requires personal signing of its unsigned IPA.
- Corrected validation of Android checksum filenames. This supersedes the unpublished Nightly.10 candidate without changing the editor.
- Nightly.9 mobile users need one manual upgrade. Keep the same app identity and back up important projects. Physical acceptance remains pending.

## 0.2.0-nightly.10 — Tablet update discovery (unpublished)

- Opt into Nightly in mobile Settings to discover compatible builds. Stable remains the default.
- Android opens the matching APK download. Confirm installation in Android. iPadOS provides an unsigned IPA that requires personal signing.
- This experimental build targets Windows x64, Android ARM64 and x86_64, and iPadOS 16+. Back up work before testing. Full physical acceptance is pending.

## 0.2.0-nightly.9 — Tablet builds and corner rounding

- Download the Android ARM64 APK for tablets or x86_64 APK for compatible emulators. Updates are manual. Keep the existing installation and signing identity.
- The iPad IPA is unsigned and requires personal Apple provisioning before installation. See docs/ipados.md. The corrected loader opened on a physical iPad in a trial build. Full device testing is pending. This build targets iPad only.
- Choose Windows, Android or iPadOS in the web download card. Mobile assets become available after protected release verification.

- Round closed native polygons, stars and eligible straight-sided corners of closed Pen paths without changing their original nodes.
- Set unequal radii in a floating editor and identify each vertex on the canvas. Adjust smoothing independently with a 60% visual reference.
- Preview compatible corner changes across variants and export animated React components for Framer Motion, Anime.js or CSS.
- Early testing build. Back up your projects before sideloading. Report issues with device, OS and reproduction steps.

## 0.2.0-nightly.8 (unpublished, superseded due to blank iPad startup) — Tablet builds and corner rounding

- Download the Android ARM64 APK for tablets or x86_64 APK for compatible emulators. Updates are manual. Keep the existing installation and signing identity.
- The iPad IPA is unsigned and requires personal Apple provisioning before installation. See docs/ipados.md. Physical acceptance is pending.
- Choose Windows, Android or iPadOS in the web download card. Mobile assets become available after protected release verification.

- Round closed native polygons, stars and eligible straight-sided corners of closed Pen paths without changing their original nodes.
- Set unequal radii in a floating editor and identify each vertex on the canvas. Adjust smoothing independently with a 60% visual reference.
- Preview compatible corner changes across variants and export animated React components for Framer Motion, Anime.js or CSS.
- Manual acceptance is pending.

## 0.2.0-nightly.7 — Stroke alignment

- Place strokes inside, centered on or outside closed shapes, closed Pen contours and editable text glyphs.
- Set alignment across a selection or override it in a variant. Open paths remain centered.
- Preview and export aligned artwork to React with Framer Motion, Anime.js or CSS. Text outlines use solid colors. Alignment changes are discrete.
- Manual acceptance is pending.

## 0.2.0-nightly.6 — Effects picker and canvas polish

- Choose the effect to add from a floating menu. Each new effect opens in its own accordion.
- New closed native shapes and closed Pen paths start with a light gray fill and black stroke. Existing artwork keeps its colors.
- Selections use a single outline with consistent handle sizes across zoom levels. Artwork effects exclude selection controls.
- Manual acceptance is pending.

## 0.2.0-nightly.5 — Web channels and inspector symbols

- Choose Stable or Nightly in web Settings. Switching saves the current workspace. The older Stable editor uses separate projects and local fonts to protect Nightly data.
- Open the matching Windows installer from the Library, or visit Releases if the download cannot be verified.
- Identify stroke thickness, horizontal position and vertical position with distinct offline symbols.
- Manual acceptance is pending.

## 0.2.0-nightly.4 — Coordinated web and Windows releases

- The public web app follows verified Windows releases, including Nightly builds. Check the version and channel in Settings.
- Desktop updates still default to Stable. Nightly updates require opt-in.
- Existing web sessions can save and reload when ready. A failed save blocks reload.
- Manual acceptance remains pending.

## 0.2.0-nightly.3 — Background blur and Effects inspector

- Blur earlier artwork inside closed native shapes without leaving sharp edges under translucent fills. Sampling stays within the same group. Tested in Chromium and Windows Playwright WebKit. Device Safari remains unverified.
- Expand multiple effects independently. Change type from the icon and edit shadow settings in place.
- Drag the handle to reorder, press Escape to cancel or use Up and Down on the handle. Undo restores the previous order.
- Manual acceptance is pending. This is an opt-in Nightly build.

## 0.2.0-nightly.2 — Advanced effects

- Add inner shadows and uniform layer blur to artwork, text and groups. Existing drop shadows retain their appearance.
- Switch, duplicate, reorder, hide and remove effects in Design. Compatible settings animate across variants in Preview and React exports.
- Try background blur on closed native shapes with translucent fills. Filtered groups limit sampling. Some WebKit builds show the fill without blur.
- Back up projects before testing. Manual review and the Nightly.1 to Nightly.2 update test are pending.

## 0.2.0-nightly.1 — Nightly preview

- Animate rich text and verified variable axes across React engines, with improved font packaging and timing inheritance.
- Add independent layer and group drop shadows. New artwork starts without an automatic shadow.
- Try a single scrolling inspector with animated property sections and corrected accessible label overflow. Manual inspector review is pending.
- Refined expressive progress indicators. Windows Settings now offers opt-in Nightly updates. Stable remains the default.

## 0.1.0 — First public early-access release

Design interactive components in the browser or the standalone Windows x64 app, then export React code. This regular release carries forward the accepted alpha.5 features.

### Design and type
- Draw shapes and Bézier paths in the vector workspace. Import SVGs, add Material Symbols and adjust gradients, strokes and appearance.
- Edit text directly, import local fonts and adjust supported variable-font axes.

### Motion and export
- Connect variants with fluid Bézier connectors in the visual Prototype graph. Test interactions in Preview with Framer Motion, Anime.js or CSS.
- Copy or download React TSX or JSX source, or generate a starter ZIP.

### Everyday use
- Keep projects locally, personalize the theme and use Material 3 Expressive controls and loading animations.
- Windows users can update directly from alpha.5 through Settings with signed OTA updates.

### Known limitations
- Early access. Animated typography export parity remains incomplete. Angular export and collaboration are unavailable.
- Native downloads support Windows x64 only. Browser and desktop projects live in separate local profiles. Back up important work before upgrading.
- Updater signatures are separate from Windows publisher certification.

## 0.1.0-alpha.5 — Windows update reliability and Settings

### New features
- Expand individual releases in Settings. Bundled notes remain available offline.

### Improvements
- Follow Theme and Settings with a horizontal selection indicator and distinct Material Symbols.
- Check for web deployments without interrupting edits. Save pending work before explicit reload.

### Fixes
- Recover from slow GitHub metadata requests with bounded retries and a verified fallback. Share concurrent checks and distinguish connectivity failures from no compatible update.

### Known limitations
- Published alpha.4 still has a 12-second timeout. If it repeatedly fails, use the official in-place installer once this release is published.
- Native updates are Windows x64 only.

## 0.1.0-alpha.4 — Signed Windows update verification

### Distribution
- Windows x64 users on alpha.2 can check for alpha.4 directly in Settings. Alpha.3 was tagged but never published.
- Windows builds now preserve the line endings Tauri generates for permissions and reject a modified checkout before uploading packages.
- The application identifier, project format and updater verification key are unchanged. This prerelease is for testing in-app download, installation, automatic restart and preservation of projects and fonts.

## 0.1.0-alpha.3 — Tagged, unpublished

Publication stopped before signing because Windows packaging rewrote tracked permission files. Alpha.4 supersedes this tag.

### Distribution
- Test signed delivery from the installed Windows x64 alpha.2 app. This build keeps the same application identity and project format.
- Automated packaging records the source revision and SHA-256 checksums. The release process signs both the update manifest and the installer.
- The alpha.3 package passed local verification with the alpha.2 signing identity. A disposable profile retained the project, graph, theme and imported font across both versions. Live discovery, installation, automatic restart and data retention across the upgrade still need confirmation.

## 0.1.0-alpha.2 — Windows update preview

### New features
- Check for a verified Windows update from Settings. Review release notes before installing.
- Find version information and the changelog alongside Theme on desktop and web.

### Improvements
- Keep working while CAC checks for releases. Choose when to download an update.
- Windows builds include a revision record and SHA-256 checksums.

### Fixes
- Web builds keep their existing deployment reload prompt separate from Windows installation.

### Compatibility and known limitations
- Install this alpha manually once. Alpha.1 cannot update itself. Windows x64 and WebView2 are required.
- Publisher signing is unavailable. Back up your work. In-place upgrades still need real installation testing.

## 0.1.0-alpha.1 — 2026-12-14

### New features
- First standalone Windows x64 editor with Design, Prototype, Preview, code export and local fonts.

### Known limitations
- Desktop projects are separate from browser storage. There is no built-in updater.
