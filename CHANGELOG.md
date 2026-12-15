# Component as Code

## 0.1.0-alpha.3 — Windows OTA verification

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
