# Component as Code project context

Snapshot dated 2026-12-13. Branch `feature/firstcommit-v1.0`, Git revision `7f11aa3` with INT-01C-R2, INT-01D and UX-LOAD-01 through R1 changes in the working tree. This file is a portable summary. Check the [handoff](handoff.md) and actual checkout when resuming.

## Product and users

Component as Code (CAC) is a local-first browser tool for designers and frontend developers building interactive components. Design the layers and component states visually, connect them, preview the result, then take generated code into a real project. The Component Library showcases interactive and editable examples. The eventual community registry should share the same editable specification. CAC remains usable on static hosting and GitHub Pages. CAC Desktop is a separate approved workstream with isolated platform adapters. [Product plan](docs/product.md) · [Desktop roadmap](docs/desktop.md)

## Stack and established interface

React, TypeScript and Vite. Motion for React animates application chrome. A project independently chooses Framer Motion, Anime.js or CSS for authored playback and output. The interface uses Material 3 tokens, Google Sans Flex, official Material Symbols and a custom CAC brand mark. Light, dark and custom palettes share the same controls. Favor visual hierarchy, clear actions, accessible icons, purposeful whitespace and compact contextual inspectors. Preserve meaningful feedback and keyboard focus. [Design guide](docs/design.md) · [Engineering rules](AGENTS.md)

## Architecture and decisions

- A versioned `ComponentProject` is the canonical editable document. The current reader emits schema v3 and retains older authored data. It stores a stable layer and state tree, geometry, paint, typography and ranges, state overrides, interactions, timing, asset references and the selected engine. Project autosave uses browser storage, and local font files use IndexedDB with content-addressed IDs.
- Design and thumbnails use shared native vector, SVG and text renderers. Playground Preview uses the canonical interaction machine and the selected engine adapter. Engine conversion is confirmed and undoable, retaining original authored data. Missing or invalid older engine fields use Framer Motion.
- The lazy export compiler emits one requested React TSX or JSX result. It caches by immutable project snapshot, effective engine, output format and compiler version. Export starts at the saved project engine and accepts a temporary generation target without changing authored Preview. Packaging rechecks local font availability and licensing. ZIPs declare the effective driver. The export-only Prism viewer tokenizes and searches source without changing its bytes.
- Playground Preview is the public playback surface. The isolated generated-code harness is retained for verification with HTTP sandbox, CSP, its one-time message channel, font byte validation and the existing generated runtime.
- Rich text remains one native editable layer. Stored ranges are grapheme aligned. A3 supports sparse per-state typography and range styles, actual variable axes in Playground, and intrinsic, wrapped and fixed sizing. Animated values stay outside saved data. Generated output uses shared text styles until A4 and reports this in Export.

[Decision log](docs/decisions.md) · [Engine and compiler contract](docs/engines.md) · [Text Motion](docs/text-motion.md) · [Vector architecture](docs/vector-architecture.md) · [Font catalog](docs/font-catalog.md)

## Status and evidence

| Status | Scope |
| --- | --- |
| Implemented and technically verified | Workspace, native vectors and SVG, Library previews, transition timing, local font persistence, rich-text authoring, A3 Playground variable-font motion, project engines, static React exports, and R4/R5 Library and Export refinements. R5 passed focused Chromium and WebKit checks for temporary export targets and output integrity, production and Pages builds, and the export gate. Evidence is in the [handoff](handoff.md). |
| UI-QA-R5B through INT-01B | Radius, layer opacity, trim and thickness use a 16 px icon, a 4 px gap, a compact 52 px editable value and a flexible Expressive track to the right edge. A 6–8 px gap separates the column from the track. Values use tabular digits and adjacent units. Long input expands on focus in an overlay, with fixed track endpoints. Trim Direction uses equal, content-sized segments. Playground uses Undo/Redo for edit recovery and contextual restoration in supported fields. Shared gradient rows keep flexible HEX and place Remove beside opacity. See the [design rules](docs/design.md#shared-editor-controls) and [handoff](handoff.md). |
| Manually accepted | 7R.3B local fonts passed 26/26. The user confirmed six UI-QA-R3 Library checks. ENG-01 passed 33/33 and UI-QA-R4 passed 31/31. |
| Implemented with deferred verification | R5 and R5B manual review, physical iPad, native pen, native touch and OS IME acceptance. Some typography fallback cases and live remote font delivery remain pending. Follow the existing [manual acceptance list](docs/overnight-review.md). |
| Deferred | WOFF2 variable metadata compatibility and comprehensive regression belong to 7R.5. Animated typography in generated code and the internal isolated harness belongs to A4–A5. |
| INT-01A technically verified | [Graph architecture](docs/interactions.md). One ordered graph, stable variant and rule IDs, explicit playback start, separate node positions, shared timing and undoable edits. Unversioned/v1/v2 migrate on read and save as v3 after validation. Invalid originals remain recoverable. Both builds, model A–I, exports and focused Chromium/WebKit passed. Manual acceptance pending. |
| INT-01B technically verified | [Visual Prototype](docs/interactions.md#int-01b-visual-authoring) replaces the strip. Design has a variant picker. Static nodes support duplication, start selection, rename, movement, confirmed deletion and return to Design. Port drops create inactive edges. Configure them in the shared inspector. Secondary path edits create local overrides. Production, Pages, graph, export and focused Chromium/WebKit checks passed. Manual review pending. |
| INT-01C-R2 | [Fluid Bézier connectors](docs/interactions.md#connector-routing) replace visually rejected R1 orthogonal routing. Stable lanes, open arrows and attached pills throughout movement. Occasional overlap accepted. Manual review pending. |
| INT-01C technically verified | [Duplication and defaults](docs/interactions.md#int-01c-duplication-and-defaults). Prototype Duplicate copies configured outgoing rules once with independent IDs. Design Add stays artwork-only. Explicit destinations win and self-loops stay local. Earlier variants suggest the first configured rule in reverse document order. Apply the inactive suggestion or select a trigger. Semantic icons share the Material registry. Manual approval pending. |
| INT-01D technically verified | [Shared graph playback](docs/interactions.md#int-01d-playback) in Preview and generated TSX/JSX. All six ZIPs built and exercised in Chrome and WebKit. One first-match component rule, explicit return priority, session cleanup and bounded rapid cycles. Manual review pending. |
| UX-LOAD-01 + R1 technically verified | Live logo transfer, complementary SVG tracks with cap clearance and success-only Export close. [Visual checks](scripts/check-progress-browser.mjs). [Shared Material loading](docs/design.md#loading-and-progress) and latest-request or exclusive operation handling. One-second major presentation, immediate cache hits and editing, no fabricated percentages. Chromium and WebKit checked. Manual acceptance pending. |
| Approved and planned | APP-01A–D Windows distribution, Text Motion and interaction scopes, WEB-01, responsive layout, advanced geometry, reusable export APIs, Angular research and planning, performance, portable projects, real collaboration and the registry. |
| Exploratory | Static-font glyph-outline morphing, future engines, Three.js and a separate 3D capability contract. Native text stays editable and incompatible outlines require explicit fallback. |

## Approved milestone order

ENG-01 accepted 33/33 → UI-QA-R4 accepted 31/31 → UI-QA-R5 → UI-QA-R5B Design inspector refinement → INT-01A graph model and migration → INT-01B visual Prototype workspace → INT-01C interaction defaults → INT-01C-R2 curves → INT-01D graph/runtime/export verification → UX-LOAD-01 + R1 → [APP-01A–D Tauri Windows distribution](docs/distribution.md) → 7R.4M-A4–A5 animated typography export parity → 7R.4M-B entrance/exit presets → 7R.4M-C whole text, character, word and proximity scopes, Flex Ripple and Text Pressure → 7R.4M-D integration → 7R.5 regression and deferred acceptance → WEB-01 Home and Components.

Use authored variants as interaction endpoints. The shared motion contract separates values, interpolation, timing and driver execution. Responsive layout, geometry, reusable output APIs, multi-framework exports, performance, portability, Cloud and registry follow their dependencies. Angular is a future target separate from the engine and output format. Anime.js and CSS are initial research candidates. The homepage showcases only real product capabilities and uses actual CAC components where practical. [Complete approved roadmap](docs/roadmap.md)

## How to resume

Start a new conversation with this file and specify whether the goal is planning or implementation. Read `AGENTS.md` and the latest `handoff.md`, check the actual branch, revision and tracked/untracked changes, then read only the sections for the next milestone. Search existing call sites and reuse the native architecture. Work in independently reviewable batches with focused Chromium and WebKit fixtures, production/Pages checks as applicable and existing export tests. Save expensive full regression for 7R.5, report actual evidence and keep physical-device checks pending until performed.

Refresh the engineering handoff, architecture, roadmap status, decisions, manual review and this snapshot at closeout. Before any authorized push, include a final updated handoff in the outgoing commit and verify the remote ref and tree afterwards. Before releases, record the version and verification before tagging. Preserve user changes and data.

**Next implementation:** APP-01A — Tauri integration and first Windows EXE. See [native readiness](docs/distribution.md). INT-01A/B/C/R2/D manual acceptance and physical-device checks are pending. Keep animated typography export parity separate and the 240 px W/H issue for 7R.5.
