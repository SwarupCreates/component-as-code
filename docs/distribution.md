# CAC distribution

INT-01D and UX-LOAD-01 are technically verified. APP-01A is next. Zero-cost-first planning only. This supersedes the older D1–D4 scheduling and wrapper options in [desktop planning](desktop.md). Keep one authoritative repository and one shared React/TypeScript frontend. Isolate native packaging and platform adapters from the browser, GitHub Pages, sandbox and generated exports.

1. **APP-01A** Integrate Tauri and produce the first Windows EXE.
2. **APP-01B** Automate Windows builds in GitHub Actions. Generate downloadable development executables after successful feature-branch validation. Keep generated binaries out of Git.
3. **APP-01C** Verify installation, offline operation and persistence across restarts and upgrades.
4. **APP-01D** Publish versioned installers through GitHub Releases and verify secure application updates.

Future targets include a PWA, Android APK, macOS DMG and experimental xtool-based iPadOS/iOS sideloading. Paid Apple Developer Program membership is deferred. Google Play registration requires thorough Android tablet testing followed by explicit user approval.

## APP-01A readiness from INT-01D

- [Project storage](../src/playground/storage.ts) uses origin-scoped localStorage. [Font storage](../src/playground/localFontStore.ts) uses the cac-local-fonts IndexedDB database. Do not assume WebView2 shares the browser profile. Check stable origins, relaunch, upgrade persistence and missing font recovery. Preserve licensed byte inclusion and validation.
- [ExportModal](../src/playground/ExportModal.tsx) and layer duplication use navigator.clipboard. Verify permissions, user gestures and existing fallbacks. [Starter ZIP](../src/playground/starterZip.ts) builds bytes in memory and uses Blob URLs and anchor downloads. Verify save dialogs, cancellation, filenames and ZIP extraction under Windows.
- HTTP(S) actions use window.open with noopener and noreferrer. Evaluate validated external dispatch through a restricted adapter. Avoid general shell access and keep untrusted content outside the privileged WebView.
- [Routing](../src/main.tsx) uses location.hash. Check deep links, BASE_URL font and catalog paths, dynamic engine chunks and bundled icons with networking disabled. Remote fonts and external destinations can still require the network.
- [The generated-code harness](../src/preview/) relies on HTTP sandbox headers, CSP, opaque origin, validated messages, Blob modules and checked font bytes. A native protocol needs equivalent isolation before enabling this harness. Keep privileged APIs out of generated code. No Tauri dependencies, installer or workflow added in INT-01D.

## Loading in future native shells

Reuse the existing early palette initialization, bundled favicon mask, local SVG/CSS indicators, matchMedia preference and AbortController lifecycle. Integrate native readiness into one startup gate, without a second timed splash. Test actual WebView2, WKWebView and Android WebView motion, masking, first paint and download permissions during packaging. Browser verification does not establish native behavior. No native dependency added.
