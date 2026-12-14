# CAC Desktop — Planning and architecture specification

**Workstream status** — APP-01A Windows alpha implemented. The original plan below remains historical. [APP-01A–D distribution](distribution.md) supersedes the historical D1–D4 sequence and wrapper options below. Tauri follows INT-01D.
**Target platform:** Standalone Chromium-based Windows desktop application (Figma Desktop-class experience) powered by the single shared React/TypeScript frontend in `src/`.

## 1. Objective

Enable Component as Code to run as an installable, offline-capable Windows desktop application while preserving a single shared frontend codebase (`src/`), full browser parity, and automated GitHub Pages web deployment ([pages.yml](../.github/workflows/pages.yml)). Desktop work (`D1`–`D4`) runs as an independent workstream and must not slow down or fork the web Playground, animation engines, Component Library, `CAC Personalize`, or code export workflows.

## 2. Non-negotiable architectural boundaries

1. **Single frontend codebase (zero UI duplication):** Desktop renders the exact same React/TypeScript modules, Material 3 tokens, `Google Sans Flex` / `Material Symbols` assets, `Playground`, `Library`, and `CAC Personalize` chrome as the web app.
2. **GitHub Pages & browser compatibility preserved:** `npm run build` and `npm run build:pages` (`vite build --base=/component-as-code/`), hash routing (`#library`, `#playground`), `localStorage` fallback, Blob downloads, and existing web workflows must work identically with zero browser breakage.
3. **Zero desktop bloat in the web bundle:** Never bundle Electron, Tauri, or Node APIs into the Vite web build (`dist/`), `export-preview.html`, or generated React starter ZIPs (`starterZip.ts`). Keep desktop wrapper code, packaging configs, and native dependencies isolated (e.g., separate `desktop/` package or optional tooling excluded from browser bundles).
4. **Platform adapter isolation (`src/platform/`):**
   - Core editor modules never call Electron/Node IPC or platform APIs directly.
   - Introduce a small typed adapter boundary (defaulting to a zero-dependency Web adapter) for file/project persistence, `.cac` open/save dialogs, native export saving, clipboard/external links, and multi-window requests.
5. **Preserve standalone preview sandbox & security model:**
   - The web standalone preview ([vite.config.ts](../vite.config.ts), [launch.ts](../src/preview/launch.ts), [entry.ts](../src/preview/entry.ts), [render.tsx](../src/preview/render.tsx)) depends on HTTP header isolation (`Content-Security-Policy: sandbox allow-scripts; frame-ancestors 'none'; form-action 'none'; base-uri 'none'`) resulting in `window.origin === 'null'`, `window.opener === null` after handshake, and `MessageChannel` code transfer.
   - Desktop must preserve this exact isolation guarantee when launching `export-preview.html` (serving bundled assets over an internal custom protocol or loopback handler that attaches equivalent CSP sandbox response headers cleanly inside an isolated child `BrowserWindow`, rather than weakening security to raw `file://`).
6. **Desktop security hardening:**
   - All renderer windows enforce `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, and `webSecurity: true`.
   - Expose only narrowly scoped, channel-allowlisted IPC helpers through `contextBridge` — never expose raw `fs`, `path`, `child_process`, or generic `ipcRenderer`.
   - Validate all IPC inputs on the main process (canonical paths inside dialog-selected files only, `.cac` schema validation via existing normalization/migration helpers in [storage.ts](../src/playground/storage.ts) & [motionMath.ts](../src/playground/motionMath.ts), and `https://`/`http://` allowlist checks via OS browser shell for `open-link` triggers or external links).

## 3. Desktop vs Web seam inventory (current codebase)

| Concern | Current Web Mechanism | Desktop Adapter Strategy (D2/D3) |
| --- | --- | --- |
| App routing & base path | Hash routes (`#library`, `#playground`); `vite build --base=/component-as-code/` | Serve desktop bundle cleanly (`--base=./` or internal app origin) while keeping `--base=/component-as-code/` intact for Pages. |
| Fonts & static icons | Local `.woff2` files in `public/fonts/` referenced from [styles.css](../src/styles.css) (`/fonts/...`); build-time `virtual:tech-stack-icons`; lazy `material-color-utilities` chunk | Ensure asset resolution supports subpath web deployment and offline desktop app origin without external CDN requests. |
| Project persistence | `localStorage` keys `cac.saved-components.v1`, `cac.active-component-id.v1`, and `cac.personalize.v1` | Keep `localStorage` fast/compatible; add durable `userData` storage adapter and `.cac` file round-tripping in D3. |
| Standalone preview | `window.open` to `export-preview.html` + `MessageChannel` handshake requiring opaque `'null'` origin | Main-process `setWindowOpenHandler` permits controlled sandboxed preview child windows served with full `export-preview.html` sandbox CSP headers. |
| Code / ZIP exports & external links | Blob `createObjectURL` downloads ([ExportModal.tsx](../src/playground/ExportModal.tsx)), clipboard copy, `window.open` with `^https?://` filter | Retain browser flows cleanly; add native Save/Save As/folder export dialogs and validated `shell.openExternal` via adapter. |

## 4. Independent desktop roadmap (D1–D4)

Desktop milestones execute only with explicit approval and remain decoupled from web Phase 2 / Phase 3 milestones.

- **D1 — Candidate Evaluation & Architecture Decision**
  - Compare **PWA**, **Electron** (preferred candidate for full Chromium parity and Figma Desktop-like UX), and **Tauri** across: Chromium rendering parity (CSS `linear()`, variable font `Material Symbols` fill animation, SVG path morphing), `export-preview.html` CSP sandbox parity, Windows installer/signing maturity, multi-window ergonomics, offline behavior, footprint, and maintenance overhead.
  - Output: recorded evaluation decision and workspace layout proposal (`desktop/`) with zero web bundle pollution.
- **D2 — Standalone Application Shell & Offline Operation**
  - Wrap the built frontend in the approved Chromium shell, verify 100% offline launch (network blocked), ensure local fonts/SVGs/chunks load reliably, persist user projects and personalization reliably across app restarts, and verify sandboxed standalone export preview child windows cleanly pass all security assertions.
- **D3 — Native Filesystem, `.cac` Projects & Multi-Window**
  - Define versioned `.cac` project file format reusing canonical `ComponentProject` normalization and `migrateLegacyStateDelays` / `resolveShapeType` backward compatibility.
  - Add native Open / Save / Save As dialogs, Windows `.cac` file associations, native folder/file export dialogs alongside starter ZIP exports, desktop keyboard shortcuts without colliding with canvas shortcuts, and multiple independent project windows with synchronized `CAC Personalize` state.
- **D4 — Windows Installer, Branding & GitHub Releases Distribution**
  - Add Windows executable installer packaging (`.exe` / NSIS or MSIX), application icon & CAC desktop branding, automated Windows release workflow producing artifacts in **GitHub Releases** (independent of GitHub Pages deployment), code-signing guidance, and future opt-in auto-update design.

## 5. Verification criteria for desktop milestones

- **No web regression:** Every desktop batch must keep `npm run build`, `npm run build:pages`, `npm run check:timing`, `npm run check:shapes`, `npm run check:personalize`, `npm run check:exports`, and `npm run check:browser` passing cleanly.
- **Desktop security & offline checks (starting D2):** Verify cold offline boot with external network blocked, `contextIsolation` + `sandbox` enabled, disallowed IPC channels rejected, `export-preview.html` opaque origin isolation enforced, and `.cac` / local storage round-trips across restart.
