# Component as Code project context

## feature/firstcommit-v1.0 · v0.2.0-nightly.8 · mobile distribution

Nightly.7 run 50640750289 passed validation, package, protected publication, public file/signature verification and Pages. Confirmed live default and Nightly 76a08a9, Stable 7c75a31 and Latest v0.1.0. This candidate adds the shared tablet shells, GEO work already completed, platform-aware web downloads and dual-ABI mobile CI. Local Pages build and Chromium/WebKit channel, selector, invalid URL fallback and isolated save checks passed, along with export checks, actionlint and release ordering. Require green Windows and mobile runs at the same SHA. Prepare signed local assets with scripts/mobile-delivery.ps1. Follow docs/distribution.md, tag once and stop at protected approval before publication or mobile attachment.

WSL Ubuntu has xtool 1.26.0, usbmuxd and pairing utilities. Windows usbipd-win 5.3.0 installed. Only an iPhone detected. Keep iPad-only IPA unchanged. Personal XTL prefix approved. Follow docs/ipados.md when the unlocked iPad is available. Apple credentials, certificate/profile, installation, Developer Mode and all physical checks pending. No ordinary features until requested.

Initial builds at 8a4e60a remain available. Android 15 x86_64 emulator passed offline startup, editing, keyboard, portrait and landscape, inspector scroll, SVG/WOFF2 import (limited metadata), Preview, file output and persistence. Pan and pinch were simulated in browsers. Hardware acceptance remains pending. See docs/mobile-architecture.md.

## GEO-01 - Nightly.8 local candidate

Corner radius, individual vertex edits, smoothing and compatible motion implemented. [Evidence and pending reviews](docs/overnight-review.md). [Nightly.7](https://github.com/SwarupCreates/component-as-code/actions/runs/50640750289) still awaits protected publication at 76a08a9. Keep that remote branch tip and tag intact until signing and coordinated verification complete. Then refresh handoff, push Nightly.8, require green CI, tag the validated SHA, dispatch and stop at protected review. No installed update or new manual acceptance. Progressive blur and advanced Text Motion remain deferred.

## Nightly.7 candidate · DES-STROKE-01

[Verified Nightly.6](docs/distribution.md) including opt-in discovery without installation. Nightly.7 adds closed-vector and editable text alignment with shared rendering and a compact Stroke selector. [Checks and pending review](docs/overnight-review.md). Six ZIPs, twelve browser runs and disposable Windows smoke passed. Solid glyph outlines only, discrete alignment, centered open paths. Preserve release protections and await protected review before publication. GEO-01 remains next. No new manual acceptance recorded.

## Nightly.6 candidate · Effects, neutral creation and selection

Nightly.5 signed prerelease and automatic Pages deployment verified, including live switching and Nightly.4 discovery in a disposable profile. No installed update. [Release details](docs/distribution.md). Nightly.6 adds an anchored four-type Effects picker, neutral closed artwork on creation and a single screen-scale selection overlay outside effects. [Technical evidence](docs/overnight-review.md). Preserve all manual reviews as pending. Stop for protected approval and verify publication before proceeding. Next is DES-STROKE-01, followed by GEO-01.

## REL-04-R1 + UI-ICON-01 · Nightly.5

Nightly.4 published and reached Pages. User acceptance failed. Fresh browsers reported Nightly.4 and Latest release 0.1.0 with no web selector. [Dual-channel Pages](docs/distribution.md) pairs a Stable 0.1.0 editor with an isolated storage adapter and Nightly.5. Existing web projects stay on Nightly. Settings saves before switching. Library promotion is web-only. Inspector symbols follow [design](docs/design.md). Local tests passed. Public switching and Nightly.5 download checks await approval and deployment. Keep effects polish, neutral defaults, stroke alignment and geometry queued.

## REL-04 · Nightly.4 candidate

Nightly.3 publication and signatures verified. [Coordinated releases](docs/distribution.md) now gate Pages on verified protected desktop publication. Confirm the first live deployment after approval. Keep manual OTA and inspector acceptance pending. Next is WEB-DL-01, then effects polish, neutral defaults, stroke alignment and corner geometry. No progressive blur or Text Motion.

## DES-EFX-02A-R1 · Nightly.3 candidate

[Uniform blur](docs/effects.md) now filters earlier siblings through the transformed native mask. The Nightly.2 sharp seam was corrected in both test engines. Effects use independent inline accordions with contextual type switching and accessible reorder. [Evidence and outstanding manual review](docs/overnight-review.md). Device Safari remains unverified. Require protected approval before publication and verify signed downloads afterwards. DES-EFX-02B remains deferred.

## DES-EFX-02A · Nightly.2 published

feature/firstcommit-v1.0 adds [ordered effects](docs/effects.md) to the existing renderer and all three React engines. Six Starter builds executed in both browsers. Chromium background blur is limited to closed native fills and WebKit rendered sharp backdrop content. [Technical evidence and pending manual checks](docs/overnight-review.md). Nightly.1 discovered Nightly.2 through the real updater in a disposable profile. Installation, restart and user acceptance remain pending. WebKit background blur is high priority for DES-EFX-02B.

## REL-03 · 0.2.0-nightly.1

Every major verified milestone now requires [protected Nightly distribution](docs/distribution.md) from feature/firstcommit-v1.0. Stable v0.1.0 remains independent. [v0.2.0-nightly.1](https://github.com/SwarupCreates/component-as-code/releases/tag/v0.2.0-nightly.1) published as a prerelease from e63f7a47458fc0073412f154a8e9381b97996a12. [Protected workflow](https://github.com/SwarupCreates/component-as-code/actions/runs/50481923604) passed validation, package and publish. All eight public downloads, binary checksums, clean revision and updater signatures verified. Stable Latest and public Pages remain v0.1.0. Manual Nightly installation and inspector review pending. v0.1.0 needs a one-time setup to opt in now. Genuine Nightly OTA awaits a newer build.

REL-02 published at 7c75a31. APP-01A 59/59 and alpha.2 preliminary 10/10 passed. Alpha.3 tagged, unpublished. Original alpha.2 timed out. Corrected alpha.2.1 → alpha.4 and direct alpha.4 → alpha.5 signed OTA succeeded. Alpha.5 passed 20/20. User confirmed installed and latest alpha.5, Up to date and cleared notification. APP-OTA-R1, UX-SETTINGS-01-R1 and REL-01 accepted within verified scope.

0.1.0 is the first regular public early-access release, preserving alpha.5 functionality, identity and trust. Tests cover direct stable transition and rejection of experimental, equal and older builds. Protected publication, Latest visibility, eight assets, signatures, live Pages and isolated alpha.5 discovery verified. User confirmed REL-02 manual OTA acceptance 10/10 and UX-LOAD-01-R3 7/7. UX-LOAD-01-R3 locally corrects shared progress dimensions, curves and success motion. TypeScript, Chromium/WebKit progress, loading and simulated OTA Settings checks passed. See [measurements](docs/design.md#progress-dimensions).

## Product and users

Component as Code (CAC) is a local-first web and Windows tool for designers and frontend developers building interactive components. Design the layers and component states visually, connect them, preview the result, then take generated code into a real project. The Component Library showcases interactive and editable examples. The eventual community registry should share the same editable specification. CAC remains usable on static hosting and GitHub Pages. CAC Desktop is a separate approved workstream with isolated platform adapters. [Product plan](docs/product.md) · [Desktop roadmap](docs/desktop.md)

## Stack and established interface

React, TypeScript and Vite. Motion for React animates application chrome. A project independently chooses Framer Motion, Anime.js or CSS for authored playback and output. The interface uses Material 3 tokens, Google Sans Flex, official Material Symbols and a custom CAC brand mark. Light, dark and custom palettes share the same controls. Favor visual hierarchy, clear actions, accessible icons, purposeful whitespace and compact contextual inspectors. Preserve meaningful feedback and keyboard focus. [Design guide](docs/design.md) · [Engineering rules](AGENTS.md)

## Architecture and decisions

- A versioned `ComponentProject` is the canonical editable document. The current reader emits schema v3 and retains older authored data. It stores a stable layer and state tree, geometry, paint, typography and ranges, state overrides, interactions, timing, asset references and the selected engine. Project autosave uses browser storage, and local font files use IndexedDB with content-addressed IDs.
- Design and thumbnails use shared native vector, SVG and text renderers. Playground Preview uses the canonical interaction machine and the selected engine adapter. Engine conversion is confirmed and undoable, retaining original authored data. Missing or invalid older engine fields use Framer Motion.
- The lazy export compiler emits one requested React TSX or JSX result. It caches by immutable project snapshot, effective engine, output format and compiler version. Export starts at the saved project engine and accepts a temporary generation target without changing authored Preview. Packaging rechecks local font availability and licensing. ZIPs declare the effective driver. The export-only Prism viewer tokenizes and searches source without changing its bytes.
- Playground Preview is the public playback surface. The isolated generated-code harness is retained for verification with HTTP sandbox, CSP, its one-time message channel, font byte validation and the existing generated runtime.
- Rich text remains one native editable layer. Stored ranges are grapheme aligned. A3 supports sparse per-state typography and range styles, actual variable axes in Playground, and intrinsic, wrapped and fixed sizing. Animated values stay outside saved data. A4 compiles resolved state and range styles with stable boundaries, loaded-face coordinates, shared layer timing and intrinsic layout probes. Generated Framer Motion, Anime.js and CSS TSX/JSX passed focused Chromium and WebKit runtime checks with real Roboto Flex glyph changes. Incompatible faces switch discretely.

[Decision log](docs/decisions.md) · [Engine and compiler contract](docs/engines.md) · [Text Motion](docs/text-motion.md) · [Vector architecture](docs/vector-architecture.md) · [Font catalog](docs/font-catalog.md)

## Status and evidence

| Status | Scope |
| --- | --- |
| APP-01B / APP-01D / UX-SETTINGS-01 | Feature CI passed on 675eb83. Local alpha.2 production, Pages, native, NSIS, Rust signature and tamper checks, Chromium/WebKit Settings fixtures, WebView2 offline relaunch and font persistence passed. Signed manifests and version-bound installers use the existing protected key. Alpha.2 user acceptance passed 10/10. Alpha.3 local builds, signature checks, security tests and cross-version offline profile rehearsal passed. Alpha.3 publication authorized. The main-only windows-release environment requires review. Both signing secret names were verified. The user reserves installation and live acceptance. |
| Mobile navbar and Library filter refinements technically verified | At 320–600px the CAC mark is 2.1rem with a 16px Library navbar inset; the mobile `filter_list` control opens an accessible Material 3 sheet beside the search field. Production build and focused Library checks passed, including touch taps, immediate selection, keyboard/backdrop dismissal, focus restoration and reduced motion. Actual preview preserved tablet/desktop category pills from 601px and had no measured horizontal overflow. The full navbar check stops later at an unresolved open-eye trim assertion (`state-mx93gqfh-9`); see the [handoff](handoff.md). |
| Implemented and technically verified | Workspace, native vectors and SVG, Library previews, transition timing, local font persistence, rich-text authoring, A3 Playground variable-font motion, project engines, static React exports, and R4/R5 Library and Export refinements. R5 passed focused Chromium and WebKit checks for temporary export targets and output integrity, production and Pages builds, and the export gate. Evidence is in the [handoff](handoff.md). |
| UI-QA-R5B through INT-01B | Radius, layer opacity, trim and thickness use a 16 px icon, a 4 px gap, a compact 52 px editable value and a flexible Expressive track to the right edge. A 6–8 px gap separates the column from the track. Values use tabular digits and adjacent units. Long input expands on focus in an overlay, with fixed track endpoints. Trim Direction uses equal, content-sized segments. Playground uses Undo/Redo for edit recovery and contextual restoration in supported fields. Shared gradient rows keep flexible HEX and place Remove beside opacity. See the [design rules](docs/design.md#shared-editor-controls) and [handoff](handoff.md). |
| Manually accepted | 7R.3B local fonts passed 26/26. The user confirmed six UI-QA-R3 Library checks. ENG-01 passed 33/33 and UI-QA-R4 passed 31/31. |
| Implemented with deferred verification | R5 and R5B manual review, physical iPad, native pen, native touch and OS IME acceptance. Some typography fallback cases and live remote font delivery remain pending. Follow the existing [manual acceptance list](docs/overnight-review.md). |
| Deferred | WOFF2 variable metadata compatibility and comprehensive regression belong to 7R.5. A5 passed technical verification. Manual review remains open. |
| INT-01A technically verified | [Graph architecture](docs/interactions.md). One ordered graph, stable variant and rule IDs, explicit playback start, separate node positions, shared timing and undoable edits. Unversioned/v1/v2 migrate on read and save as v3 after validation. Invalid originals remain recoverable. Both builds, model A–I, exports and focused Chromium/WebKit passed. Manual acceptance pending. |
| INT-01B technically verified | [Visual Prototype](docs/interactions.md#int-01b-visual-authoring) replaces the strip. Design has a variant picker. Static nodes support duplication, start selection, rename, movement, confirmed deletion and return to Design. Port drops create inactive edges. Configure them in the shared inspector. Secondary path edits create local overrides. Production, Pages, graph, export and focused Chromium/WebKit checks passed. Manual review pending. |
| INT-01C-R2 | [Fluid Bézier connectors](docs/interactions.md#connector-routing) replace visually rejected R1 orthogonal routing. Stable lanes, open arrows and attached pills throughout movement. Occasional overlap accepted. Manual review pending. |
| INT-01C technically verified | [Duplication and defaults](docs/interactions.md#int-01c-duplication-and-defaults). Prototype Duplicate copies configured outgoing rules once with independent IDs. Design Add stays artwork-only. Explicit destinations win and self-loops stay local. Earlier variants suggest the first configured rule in reverse document order. Apply the inactive suggestion or select a trigger. Semantic icons share the Material registry. Manual approval pending. |
| INT-01D technically verified | [Shared graph playback](docs/interactions.md#int-01d-playback) in Preview and generated TSX/JSX. All six ZIPs built and exercised in Chrome and WebKit. One first-match component rule, explicit return priority, session cleanup and bounded rapid cycles. Manual review pending. |
| UX-LOAD-01-R2 technically verified | [Interface entrances](docs/design.md#interface-entrances) for Library and Design. File changes reveal artwork only. [Browser evidence runner](scripts/check-entrance-browser.mjs). Manual acceptance pending. |
| UX-LOAD-01 + R1 technically verified | Live logo transfer, complementary SVG tracks with cap clearance and success-only Export close. [Visual checks](scripts/check-progress-browser.mjs). [Shared Material loading](docs/design.md#loading-and-progress) and latest-request or exclusive operation handling. One-second major presentation, immediate cache hits and editing, no fabricated percentages. Chromium and WebKit checked. Manual acceptance pending. |
| APP-01A manually accepted 59/59 | [Windows x64 alpha](docs/distribution.md) on Tauri 2 and system WebView2. Unsigned EXE and per-user NSIS. Isolated native storage. Alpha.1 needs one manual upgrade to enable OTA. |
| Approved and planned | Alpha.5 verification and first regular release, Text Motion and interaction scopes, WEB-01, responsive layout, advanced geometry, reusable export APIs, Angular research and planning, performance, portable projects, real collaboration and the registry. |
| Exploratory | Static-font glyph-outline morphing, future engines, Three.js and a separate 3D capability contract. Native text stays editable and incompatible outlines require explicit fallback. |

## Approved milestone order

ENG-01 accepted 33/33 → UI-QA-R4 accepted 31/31 → UI-QA-R5 → UI-QA-R5B Design inspector refinement → INT-01A graph model and migration → INT-01B visual Prototype workspace → INT-01C interaction defaults → INT-01C-R2 curves → INT-01D graph/runtime/export verification → UX-LOAD-01 through R2 → [APP-01A–D Tauri Windows distribution](docs/distribution.md) → alpha.5 → approved v0.1.0 → 7R.4M-A4–A5 accepted → DES-EFX-01 accepted → UX-INSPECTOR-01 → DES-EFX-02A/B → 7R.4M-B entrance/exit presets → C1 region interactions → C2 Flex Ripple → C3 depth of field → 7R.4M-D export verification → 7R.5 regression and deferred acceptance → WEB-01 Home and Components.

Use authored variants as interaction endpoints. The shared motion contract separates values, interpolation, timing and driver execution. Responsive layout, geometry, reusable output APIs, multi-framework exports, performance, portability, Cloud and registry follow their dependencies. Angular is a future target separate from the engine and output format. Anime.js and CSS are initial research candidates. The homepage showcases only real product capabilities and uses actual CAC components where practical. [Complete approved roadmap](docs/roadmap.md)

## How to resume

Start a new conversation with this file and specify whether the goal is planning or implementation. Read `AGENTS.md` and the latest `handoff.md`, check the actual branch, revision and tracked/untracked changes, then read only the sections for the next milestone. Search existing call sites and reuse the native architecture. Work in independently reviewable batches with focused Chromium and WebKit fixtures, production/Pages checks as applicable and existing export tests. Save expensive full regression for 7R.5, report actual evidence and keep physical-device checks pending until performed.

Refresh the engineering handoff, architecture, roadmap status, decisions, manual review and this snapshot at closeout. Before any authorized push, include a final updated handoff in the outgoing commit and verify the remote ref and tree afterwards. Before releases, record the version and verification before tagging. Preserve user changes and data.

**7R.4M-A4 accepted 8/8.** [A5 technical verification](docs/text-motion.md#a5-generated-applications) passed for six separately installed starters across Chromium and WebKit, including real local glyphs, reversal, settling and reduced motion. Chromium also compared Preview, isolated output and a built starter, verified real Google delivery and restored an omitted font offline. Compiler requests include verified range-only axes. Sparse spring defaults follow the selected preset. No public release changes.

**DES-EFX-01** Opt-in [layer and group effects](docs/vector-architecture.md#layer-and-group-effects) replace built-in editor/compiler shape shadows. One alpha-based renderer implements independent slots, group compositing and animated variant overrides. Six starter builds passed in Chromium and WebKit. Group effects must be removed before ungrouping. [User-confirmed acceptance](docs/overnight-review.md) reached DES-EFX-01 10/10 and 7R.4M-A5 4/4.

**UX-INSPECTOR-01** The inspector body contains absolute accessible labels and owns scrolling. Shared Motion grid disclosures passed Chromium/WebKit checks at 240–375 px, including reversal and reduced motion. [Manual review](docs/overnight-review.md) pending.

**Next checkpoint** DES-EFX-02B after Nightly.2 review, then 7R.4M-B. Advanced Text Motion, character and proximity effects, design and geometry follow the roadmap. INT-01A/B/C/R2/D manual acceptance, physical-device checks and the 240 px W/H issue remain open.
