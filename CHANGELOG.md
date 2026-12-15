# Component as Code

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
