# CAC distribution

Windows first, zero-cost-first. Keep the shared [interface entrances](design.md#interface-entrances) and web sandbox. This supersedes the older D1–D4 scheduling and wrapper options in [desktop planning](desktop.md). Keep one authoritative repository and one shared React/TypeScript frontend. Isolate native packaging and platform adapters from the browser, GitHub Pages, sandbox and generated exports.

1. **APP-01A** Integrate Tauri and produce the first Windows EXE.
2. **APP-01B** Automate Windows builds in GitHub Actions. Generate downloadable development executables after successful feature-branch validation. Keep generated binaries out of Git.
3. **APP-01C** Verify installation, offline operation and persistence across restarts and upgrades.
4. **APP-01D** Publish versioned installers through GitHub Releases and verify secure application updates.

Future targets include a PWA, Android APK, macOS DMG and experimental xtool-based iPadOS/iOS sideloading. Paid Apple Developer Program membership is deferred. Google Play registration requires thorough Android tablet testing followed by explicit user approval.

## APP-01A acceptance · 2026-12-15

User manual acceptance **59/59 passed** for 0.1.0-alpha.1. Installation and launch 5/5, startup and visuals 8/8, native windows 6/6, Design 8/8, file handling 5/5, Prototype and Preview 6/6, code and downloads 7/7, persistence and offline 9/9, shutdown and uninstall 5/5. Standalone, setup, shortcut, project and font restoration, exports and repeated shutdown worked. The residual process seen in automated stress did not recur manually. Keep it under observation. Physical touch and pen remain pending.

## APP-01A Windows alpha

Use [Tauri 2](https://v2.tauri.app/start/) with the system Evergreen WebView2 runtime. One React editor serves all targets. The standard decorated window opens at 1360 × 880 logical px with a 420 × 540 minimum. The icon uses the resting paths in public/favicon.svg on a light tile. No new splash screen. The permanent reverse-domain identifier is `com.swarupcreates.componentascode`. Keep both that identifier and the `https://tauri.localhost` origin stable. Cargo supplies `0.1.0-alpha.1` from the existing 0.1.0 product line. Increment alpha numbers for test builds. Do not infer release ordering solely from Windows numeric file versions.

### Development

- Follow [Windows prerequisites](https://v2.tauri.app/start/prerequisites/). Use Node 22, npm, stable Rust with the x86_64-pc-windows-msvc target, Visual C++ x64 Build Tools, a Windows SDK and Evergreen WebView2. Run `npm ci`. Keep package-lock.json and src-tauri/Cargo.lock together. First builds need network access for dependencies and bundling tools.
- `npm run dev:desktop` reuses the CAC Vite service on 127.0.0.1:4317 or starts a temporary one. The launcher also checks the default user Cargo bin directory. Normal web dev and Pages builds remain independent.
- `npm run build:desktop` builds dist-desktop using the same Vite configuration, then runs the pinned Tauri CLI with locked Cargo resolution. Use the CLI for release builds so the custom protocol embeds all assets. The normal web output is still dist. Keep target, gen, local profiles, staging assets and installers out of Git.
- `npm run check:desktop` launches the release binary in a temporary WebView2 profile with a loopback-only diagnostic port, separate from normal use. Set CAC_QA_CAPTURE for screenshots. Never enable remote debugging in production configuration.

### Trust and storage

The [shell](../src-tauri/src/main.rs) restricts top-level navigation to the editor. It denies new windows and hands validated external HTTP(S) URLs to the OS through the Rust opener function. No opener plugin is registered in JavaScript. [Capabilities](https://v2.tauri.app/security/capabilities/) grant no commands. No general file, shell or remote IPC grants. The [CSP](https://v2.tauri.app/security/csp/) restricts scripts to local assets with Tauri hashes, disallows frames, objects and forms, and limits remote resources to font and symbol providers. The generated-code test page requires an HTTP sandbox response header and is omitted from desktop. Authored Preview uses the shared playback controller. Keep generated code out of the editor execution context.

Desktop storage belongs to the WebView2 profile. LocalStorage covers saved documents, active ID, graph, project engine, preferences and browser-compatible recovery records. Imported font bytes stay in IndexedDB. Imported SVG content travels in project data. Browser, dev and production origins are separate. No automatic migration or complete editable portable project transfer. Generated source and Starter ZIP are delivery formats. Clearing app data may lose local work. Defer file management and upgrade testing to APP-01C.

### Build and installation record · 2026-12-14

Branch `feature/firstcommit-v1.0`, base `5fbf09f` plus uncommitted R2 and APP-01A. This developer build was not published. Both files below are copied and hash-verified in `C:/workspace/CAC-0.1.0-alpha.1-x64/` with SHA256SUMS.txt. Original paths relative to src-tauri/target/release follow.

| Artifact | Bytes | SHA-256 |
| --- | ---: | --- |
| component-as-code.exe | 9,087,488 | 6EB843354801678DFD3838844F280122FAFA8CE36B7299DE55882BB979A302AB |
| bundle/nsis/Component as Code_0.1.0-alpha.1_x64-setup.exe | 2,483,226 | E2C83C620AFAF5D297C6B38C665A01FE24811E17F610E2CEB34C2B3730E75F03 |

Both are unsigned. Verify with PowerShell `Get-FileHash -Algorithm SHA256` before use. Hashes check integrity only. They cannot authenticate the publisher. Expect possible SmartScreen or unknown-publisher warnings. Keep Windows protections enabled. Run the application directly with Evergreen WebView2 installed or run the per-user setup and start Component as Code from Start. The [NSIS installer](https://v2.tauri.app/distribute/windows-installer/) uses an x86 bootstrap executable for the x64 payload. Downloading a missing WebView2 runtime requires internet access.

Build host used Node 22.17.1, npm 10.9.2, MSVC 14.29 from Build Tools 2019, SDK 10.0.19041.0, WebView2 158.0.4370.61, Rust/Cargo 1.100.1 and Tauri/CLI 2.13.1. Tauri info missed the MSVC installation. Direct tool inspection and successful linking verified it. Rust was installed user-locally without changing global PATH. The CLI initially timed out fetching NSIS. Official NSIS 3.13 and tauri-utils 0.6.1 archives were checked against Tauri's published bundler digests and placed in the user cache. Subsequent full build succeeded. The 19 desktop frontend files total 2,302,196 bytes before packaging.

Run [native smoke](../scripts/check-desktop.mjs) from the repo. For the extended checks set CAC_QA_ROBOTO_FLEX_TTF to a licensed roboto-flex.ttf fixture, CAC_QA_DOWNLOADS=1 for browser-managed test downloads, CAC_QA_CLIPBOARD=1 to replace clipboard text with source, and CAC_QA_LINK=1 to open the repository compare page in the default browser. Use a disposable test environment. WebView2 automation uses a temporary profile for both launches and closes the window normally. Set CAC_QA_CAPTURE to store captures. No test flags or profile paths ship in the app.

### Technical verification

The final release EXE ran without port 4317 and with external DNS blocked in a disposable WebView2 profile. Launch through logo landing took 2,545 ms and 2,495 ms on restart, including test attachment. The original logo, Material indicator, Library and Design rendered. The Design viewport and document both measured 1360 × 880. A 620 px window exposed hero overlap. The existing stacked hero now applies through 780 CSS px and the editor clips transient panel travel. Native resize was rechecked. Vite ignores native output to avoid editor reloads during builds.

- Created a disposable project and rectangle, edited text, imported Roboto Flex and SVG via file inputs, rejected script markup, switched to CSS, duplicated a variant, connected it and reached State 2 through Preview. Saved shapes, text, graph, engine and the local face returned after a normal window close and restart. Light, dark, custom and emulated reduced motion passed.
- Both clipboard writes reported success. Compared real WebView2 downloads to displayed TSX, JSX and SVG JSX. Starter ZIP contained the exact licensed test font bytes. OS save dialogs, cancellation, clipboard paste into a second program and file chooser UX still need manual review.
- Native IPC opener invocation was denied, the HTTP harness was absent, executable inline frame content and Blob frames were blocked. Inert srcdoc markup alone can render. The repository compare link opened in Chrome, leaving the single editor window on the app origin. This link check preceded the final layout-only rebuild. Remote font discovery, external symbols, links and hosted services may require connectivity.
- Native controls tested at 96 dpi. Rapid synchronous window manipulation with repeated screen capture twice left a process after closing. Test processes were stopped. A clean launch/close and separate maximization, restoration, minimization and restoration with state checks exited normally. Repeat manually at multiple scaling factors. Dragging, physical touch/pen, first-paint flash, other Windows hosts and installer execution remain unaccepted.
- Production and Pages builds, Library, loading, R2 entrance, export compilation and Chromium/WebKit UI-QA-R4 source, ZIP and sandbox checks passed. The dev launcher was not separately exercised. Native checks used release binaries. See [manual review](overnight-review.md) and C:/workspace/CAC-0.1.0-alpha.1-x64/evidence.zip.

### APP-01B plan

Use the authoritative repository on Windows runners. Validate web, focused browser and native builds. `npm run check:updates` exercises release metadata validation, channel selection, signed-package gating and the frontend update lifecycle without requiring a browser or native installer; it does not verify a live GitHub release or installation. Cache npm downloads and Cargo inputs keyed by both locks, cancel superseded builds and upload development EXE and NSIS artifacts for successful feature-branch pushes with revision and SHA-256 manifest. Only approved release tags may publish versioned GitHub Releases. No publishing or automation in APP-01A.

## Original compatibility checklist

- [Project storage](../src/playground/storage.ts) uses origin-scoped localStorage. [Font storage](../src/playground/localFontStore.ts) uses the cac-local-fonts IndexedDB database. Do not assume WebView2 shares the browser profile. Check stable origins, relaunch, upgrade persistence and missing font recovery. Preserve licensed byte inclusion and validation.
- [ExportModal](../src/playground/ExportModal.tsx) and layer duplication use navigator.clipboard. Verify permissions, user gestures and existing fallbacks. [Starter ZIP](../src/playground/starterZip.ts) builds bytes in memory and uses Blob URLs and anchor downloads. Verify save dialogs, cancellation, filenames and ZIP extraction under Windows.
- HTTP(S) actions use window.open with noopener and noreferrer. Evaluate validated external dispatch through a restricted adapter. Avoid general shell access and keep untrusted content outside the privileged WebView.
- [Routing](../src/main.tsx) uses location.hash. Check deep links, BASE_URL font and catalog paths, dynamic engine chunks and bundled icons with networking disabled. Remote fonts and external destinations can still require the network.
- [The generated-code harness](../src/preview/) relies on HTTP sandbox headers, CSP, opaque origin, validated messages, Blob modules and checked font bytes. A native protocol needs equivalent isolation before enabling this harness. Keep privileged APIs out of generated code.

## Loading in future native shells

Reuse the existing early palette initialization, bundled favicon mask, local SVG/CSS indicators, matchMedia preference and AbortController lifecycle. Integrate native readiness into one startup gate, without a second timed splash. Test actual WebView2, WKWebView and Android WebView motion, masking, first paint and download permissions during packaging. Browser verification does not establish native behavior.
