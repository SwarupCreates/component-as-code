# CAC — Development backlog

UI-QA-R4 records the Library and Export refinements and establishes the [portable project context](../CHATGPT-CONTEXT.md). ENG-01 passed manual acceptance 33/33. INT-01A is the next implementation task after R4.

The [approved execution order and expanded roadmap](roadmap.md) supersede earlier sequencing below. ENG-01 establishes the project engine. INT-01A–D follow before 7R.4M-A4–A5. The roadmap captures the graph workspace, interaction defaults and scopes, Home and Components, and the later layout, geometry, exports, performance, portability, cloud and registry workstreams.

Baseline: user-reported successful independent React ZIP test with Default, Hover and Select states, custom springs and Bézier curves. Preserve existing export and preview behavior. Findings below come from the guided UX walkthrough, not an independent source-code audit. Reconcile with current branch and handoff before implementation; skip completed items.

## APP-01B updater CI check repair — technically verified

- Restored the missing `scripts/check-updates.mjs` referenced by `npm run check:updates`. The focused, browser-free check covers release metadata validation and ordering, release channels, signed Windows package gating, save protection, download progress, install lifecycle and failure handling.
- `npm run check:updates` and `git diff --check` passed locally. The Windows workflow has not yet been rerun; no live release or native installation was tested. See the [handoff](../handoff.md).

## Phase 1 — UI polish (next sprint)

### Mobile navbar and Library filters — implemented 2026-12-15

- At `max-width: 600px`, increased the CAC navbar mark to 2.1rem with a proportionally adjusted animation scale and set the Library navbar inset to 16px. Desktop and tablet styles remain unchanged.
- Replaced the mobile category pills with a compact `filter_list` button beside the flexible search field. The Material 3 bottom sheet presents the existing categories and supports immediate selection, touch, keyboard dismissal and focus handling, backdrop dismissal, and reduced motion. Added the official ligature to the local font subset.
- `npm run build` and focused `npm run check:library` passed. A production preview showed the mobile treatment at 320/375/600px and the unchanged pills at 601/768/1280px, without horizontal overflow.
- `npm run check:navbar` did not complete: after the responsive assertions, its eye-animation check observed a transparent trim at `state-mx93gqfh-9` where it expected the theme-colored open-eye trim. Keep this animation verification open; it was not changed in this task.

- **7R.5 WOFF2 compatibility.** Close local WOFF2 metadata decoding and variable-axis parity in browsers without native Brotli decompression. 7R.3B passed the user's 26 manual checks. Keep its storage, font identity and export contracts intact.

- The genuine 1,961-family snapshot is generated. The authored face stays separate from chrome and enabled axes depend on the loaded binary. 7R.3A-R4 verified the supplied Google Sans Flex and Roboto Flex release files in Chromium and WebKit. Live remote delivery is a separate check.
- 7R.4 and UI-QA-R3 add automatic text sizing, solid state-aware Fill, contextual type Details, official Format Align symbols, and adaptive Library previews. Manual acceptance remains pending. Text gradients and strokes, font-specific feature editors and state typography interpolation stay in the roadmap. See [Text Motion](text-motion.md). Keep comprehensive UI and typography verification in 7R.5 and GEO-01-04 after it.
- [x] Shape insertion: subtle spring scale-in from a small nonzero scale, with restrained overshoot and settle, inspired by classical character animation. Animate an editor-only wrapper so authored transforms and exported animations remain unchanged. Respect reduced motion.
- [x] Remove duplicate Shape, Icons and SVG controls from Layers. Keep Add Shape, Icons and Import SVG centered in the top toolbar, independent of side content widths; adapt gracefully at narrow widths.
- [x] Replace Saved (count) with compact accessible save status: check when saved, spinner while saving, distinct unsaved/error state. Place New beside editable project name (Untitled). Preserve existing project management and save behavior; do not imply persistence before success.
- [x] Icon modal: retain search; distinguish Outlined, Rounded and Sharp families with illustrative icons and accessible labels. Replace fill toggle with compact Outline/Filled dropdown; keep family and fill independent.
- [x] Make Add State a card matching existing state-card dimensions, with plus above label. Center secondary-state delete cross inside its button; preserve hit area and keyboard access.
- [x] Home/library header stays sticky with translucent backdrop blur as content scrolls; ensure readable contrast and correct stacking.
- [x] Mobile navigation only: harmonize Playground, Contribute, selected Library and Buy Me a Coffee styling, retaining clear active state. Preserve desktop visual design. (Resolved `.nav-right` `2px` overflow at `375px`.)
- [x] Hamburger morph: top/bottom strokes translate and rotate ±45° into X, middle fades out; reverse smoothly. Preserve accessible expanded state and reduced motion.
- [x] Integrate Tech Stack Icons npm package after checking official package name, API, license and available identifiers. Use appropriate logos for actual supported export targets and animation engines (React TSX, Angular when supported, Motion, Anime.js, CSS where applicable). Use fallback icons for missing brands; do not imply unsupported exports. Avoid importing entire catalog unnecessarily. (Installed `tech-stack-icons@3.7.10` as a devDependency; selective build-time extraction via `virtual:tech-stack-icons`, centralized `TechStackLogo`, local Anime.js fallback, `angular` reserved as unsupported, MIT attribution in `THIRD_PARTY_NOTICES.md`.)

### Batch 5 — CAC Personalize
- [x] Move Light/Dark/System switcher out of top-right navigation into a floating bottom-left Material Symbols palette button opening a Framer Motion personalization popover that avoids obstructing canvas, layers, states, or mobile nav.
- [x] Preserve independent Light, Dark, and System appearance modes across all palettes.
- [x] Add built-in Material 3 tonal palettes: Autumn (existing warm terracotta preserved), Winter (cool blue), Spring (fresh green), Summer (warm yellow/gold), Blossom (soft pink), and Midnight (violet/purple), with Material You multicolor previews.
- [x] Add deterministic Northern Hemisphere calendar seasonal auto-theming (Dec–Feb Winter, Mar–May Spring, Jun–Aug Summer, Sep–Nov Autumn) without location or network APIs, switching to manual when a palette is picked explicitly.
- [x] Local-first versioned `localStorage` preference schema with migration from `cac-theme-preference`, zero-FOUC pre-render theme resolution, reload/focus/boundary reevaluation, and Reset Personalization action.
- [x] Custom theme creator with name, primary + optional secondary/tertiary seeds (hex + interactive 2D saturation/brightness + rainbow hue slider spectrum picker), lazy-loaded `@material/material-color-utilities` (`0.4.0`, Apache-2.0) tonal generation, live draft preview, Apply/Cancel, and local save/edit/delete.
- [x] Smooth centralized CSS application-wide color transitions respecting reduced motion and pointer drags while keeping user component colors, shapes, SVGs, projects, exports, and `#eeede7` artboard paper strictly isolated.

## Phase 2 — Playground expansion, interaction model and functional library

### Batch 1 — Shape Selection Modal and Expanded Shape Collection
- [x] Replace direct rectangle insertion on toolbar **Add Shape** with a searchable, filterable **Add Shape** modal (`ShapeModal`) aligned with `IconsModal` tokens, responsive grid, keyboard/focus handling, and geometric SVG previews (no redundant toolbar button).
- [x] Centralized typed shape registry (`src/playground/shapes.ts`) covering Basic (Rectangle, Rounded rectangle, Square, Rounded square, Circle, Ellipse, Triangle, Right triangle, Diamond, Rhombus, Parallelogram, Trapezoid), Polygons (Pentagon, Hexagon, Octagon, Five-point star, Six-point star), Lines & curves (Horizontal line, Vertical line, Diagonal line, Curved line, Arc, Arrow), and Additional geometric shapes (Pill / Capsule, Semicircle, Ring / Donut, Cross / Plus). *Dependency note:* Sphere with an editable gradient is withheld until gradient fills/stops and cross-engine gradient animations are supported in `LayerProps`, `PropertiesPanel`, and exporters.
- [x] Context-aware geometry editing in `PropertiesPanel` (rectangle/square corner radius only where geometric corners apply; polygon sides, star points & inner radius, ring/arm thickness, skew, arc angles, line endpoints, quadratic curve control point) plus reusable `ColorSpectrumPicker` integration, while preserving backward compatibility for existing `rectangle` projects, `shapeEnterSpring` insertion entrance, Preview (`Framer Motion`, `Anime.js`, `CSS`), persistence, and TSX/JSX/ZIP exports.

### Batch 2 — Simplified Prototype Interaction Controls
- [x] Replace separate entry/exit delays with one unified `Delay` property per interaction/transition alongside trigger, action, destination, engine, animation, easing, and duration, preserving independent forward/reverse delays and safely migrating distinct legacy state delays without silent loss. (`TransitionConfig.delayMs`, single `Delay` field per rule in `PrototypePanel`, pre-commit `pendingTimerRef` wait/cancellation/preemption across `useStateMachine.ts` and `codegenRuntime.ts`, explicit `mouse-leave`/`mouse-up` priority over `tempRef` revert, and lossless idempotent `migrateLegacyStateDelays` on load—note `back` stack rules statically preserve source `exitDelayMs` since runtime history target is dynamic.)

### Batch 3 — Functional Component Library & Cloud Stack Integration
- [x] Introduce a typed, static local component registry supporting live interactive preview, explicit editability transparency, and direct opening into **Playground** (`Inspect & code` -> `#playground`) without duplicating Playground's code/export/preview modal (`src/library/types.ts`, `src/library/registry.ts`, `src/library/LibraryPreview.tsx`, `src/library/PreviewBoundary.tsx`, `src/library/PlaygroundPreviewAdapter.tsx`, `src/Library.tsx`, `src/playground/storage.ts`, `src/main.tsx`, and `src/Playground.tsx` replace obsolete stub `studies.tsx`/`art.css` and remove redundant intermediate `ComponentDetailModal`/`CodeHighlight` UI; includes `LazyMotion` `strict={false}` isolation inside `LibraryPreview`, `#131317` / `#eeede7` theme-isolated preview stages, `PreviewErrorBoundary`, deep-cloned isolated copies, and blocked-`localStorage` overwrite confirmation).
- [x] Integrate `cloud-stack` (`CloudStack.tsx` reference preview + `cloudStackTemplate.ts` 6-layer editable CAC template alongside `Tilt Card`) with SVG `<linearGradient>` defs and `useId()` uniqueness, `Collapsed`/`Expanded` states, spring `stiffness: 400`, `damping: 35`, and full regression verification (`build`, `build:pages`, `check:library`, `check:timing`, `check:shapes`, `check:personalize`, `check:exports`, `check:browser`). *Reconciled for Phase 3 Batch 5:* Full collapsed dark/outline crossfade, per-layer card staggers (`0 / 0.05 / 0.10`), and nested card groups await Phase 3.

### Batch 5 (Final UI Refinement & State Variant Renaming) — Animation Engine Dropdown, Sliding Pills & State Renaming

ENG-01 moved the editable engine selection from the Prototype and Export surfaces to project creation and My Files. The following items describe the earlier Batch 5 checkpoint.
- [x] Replaced the cramped horizontal engine pills in `PrototypePanel` and `ExportModal` with reusable, accessible `AnimationEngineSelector` (`src/components/AnimationEngineSelector.tsx`) backed by centralized `src/playground/engines.ts` (accommodating future `gsap`, `lottie`, `threejs` without exposing unsupported engines), displaying only the active engine when collapsed alongside a `28–30px` `TechStackLogo`, rotating Material Symbols `chevronDown`, concise descriptions, keyboard navigation, Escape/outside-click dismissal, focus restoration, and reduced-motion support.
- [x] Replaced `animejs` fallback badge in `src/components/TechStackLogo.tsx` with the supplied theme-aware SVG ([C:/Users/srpcr/Downloads/animeJsIcon.svg](C:/Users/srpcr/Downloads/animeJsIcon.svg)): dark theme `#000000` circle / `#FFFFFF` `'a'` / `#EB5049` accent, light theme `#FFFFFF` circle (subtle border) / `#000000` `'a'` / `#EB5049` accent, preserving `inverted` behavior; updated the top-right Playground `Design` mode icon (`src/components/iconRegistry.ts` + `src/Playground.tsx`) to Material Symbols `stylus_fountain_pen`.
- [x] Built reusable `AnimatedSegmentedControl` (`src/components/AnimatedSegmentedControl.tsx` + `selectionSpring` in `src/motion.ts`) with per-instance `LayoutGroup` scoping, `wrapSafe` detection, semantic MD3 tokens, and synchronous reduced-motion switching across `Design`/`Preview`, Inspector `Design`/`Prototype`, Export View & `TSX`/`JSX`, `IconsModal` family, `ShapeModal` categories, Library `Card arrangement` / `Component category` / `Component origin`, Personalize `Light`/`Dark`/`System`, and single-row desktop `<nav>` links (`src/main.tsx`).
- [x] Implemented complete State Variant Renaming (`validateStateName` in `src/playground/types.ts`, `CanvasStage.tsx` double-click / `F2` / top-left `.state-rename-btn` / `contextmenu` inline editing, and `PrototypePanel.tsx` State Settings input for both base and variant states), trimming whitespace, rejecting empty/case-insensitive duplicates cleanly without silent overwrites, keeping `isBase` inheritance & stable `state.id` references, fixing `Base · <name>` badges (`PropertiesPanel.tsx` / `PrototypePanel.tsx`), and persisting through reload & serialized metadata exports.
- [x] Verified via `build:pages`, `build`, `check:library`, `check:timing`, `check:shapes`, `check:personalize`, `check:exports`, and `check:browser` (dropdown sync/keyboard/rapid toggle, `animeJsIcon.svg` light/dark polarity, `stylus_fountain_pen`, sliding pill frames & isolation, state renaming/persistence/exports, reduced motion, theme palettes, and `375px` mobile layout).

### Batch 5.1 — UI Acceptance Refinements
- [x] Refined mobile navigation (`<= 820px`) inside a single seamless sticky translucent `.topbar` (`var(--topbar-bg)` + `backdrop-filter: blur(12px)`), rendering capsule-pill (`border-radius: 9999px`) navigation links plus a Personalize menu pill while animating natural content height via `layoutSpring`, preserving hamburger-to-X motion, rapid reversal without snapping, reduced-motion instant switching, and unchanged desktop navigation (`src/main.tsx`, `src/styles.css`).
- [x] Replaced the floating mobile Personalize FAB (`<= 820px`) with a top-nav Personalize option that collapses the mobile menu smoothly and launches Personalize (`src/components/PersonalizeLauncher.tsx`) as an attached full-width translucent frosted-glass bottom sheet (`top grab handle`, `safe-area-inset-*`, internal scrolling, Escape/scrim/close dismissal, focus restoration), leaving desktop FAB and popover unchanged.
- [x] Removed bottom state-dock rename pencils, context menus, feedback banners, and dock inline inputs from `src/playground/CanvasStage.tsx` / `src/editor.css`; streamlined state renaming exclusively in Prototype Inspector `State Settings` (`src/playground/PrototypePanel.tsx`) as a minimal click-to-edit control mirroring `.file-name-btn`/`.file-name-input` with subtle hover/focus edit hint, Enter/blur commit, Escape cancel, validation, and Base-state support.
- [x] Integrated global `EyedropperButton` (`src/components/EyedropperButton.tsx`, Material Symbols `colorize` icon in `src/components/iconRegistry.ts`) with `'EyeDropper' in window` feature detection, cancellation handling, and a non-privileged DOM/SVG/Canvas sampling fallback across Shape Fill/Stroke, SVG/Icon Fill/Stroke (`src/playground/PropertiesPanel.tsx`), and Personalize Primary/Secondary/Tertiary seed pickers (`src/components/ColorSpectrumPicker.tsx`), syncing HEX, SV/Hue thumbs, swatches, and opacity while maintaining export isolation.

## Phase 3 — Advanced Vector Editor ([vector-architecture.md](vector-architecture.md))

### Batch 1 — Native SVG Model, Editable Paint & Selection Colors
- [x] Introduced explicit `VectorPaint` (`'none' | 'solid' | 'gradient'`), layer `opacity`, `strokeLinecap`/`strokeLinejoin`, `svgEditMode: 'preserve' | 'override'`, `sourceKind: 'symbol' | 'svg'` discrimination (`Imported SVG` caption without `"Change Material Symbol"`), and Figma-inspired `SelectionColorsSection` (`src/playground/svgPaint.ts`, `src/playground/SelectionColorsSection.tsx`, `src/playground/PropertiesPanel.tsx`, `src/playground/LayerPanel.tsx`) allowing per-slot HEX/spectrum/eyedropper/opacity/None edits and single/`Reset all` restores while hiding inert uniform paint controls in `'preserve'` mode.
- [x] Resolved imported SVG pipeline bugs against `logo.svg` and `CloudStack` (`renderGraphicNodes.ts`, `svgToReact.ts`, `CanvasStage.tsx`, `LiveAnimatedComposition.tsx`, `codegen.ts`, `storage.ts`): SVG-seeded paints replacing `#df5936`/`0`, true `strokeWidth: 0` outline hiding, independent Fill vs Stroke editing without `fill="none"` clobbering or double opacity stacking, non-destructive mode toggling, deduplicated `<defs>` + animated `preserve <-> override` crossfades (`CloudStack` Collapsed `#131317`/`#5a5d7b` <-> Expanded brand colors & Azure gradients) with authored transition timing across Framer Motion, Anime.js, CSS, TSX/JSX, ZIP, and lossless v1 backfill migration. *(Verified by `check:vectors`, `check:exports`, `check:library`, and Playwright `check:browser`. Remaining `strokeMiterlimit`/`strokeDasharray`/`strokeDashoffset`/`fillRule` keyframes and `"Convert to editable layers"` path decomposition remain intentionally scoped to Batches 2–6 alongside nested grouping, Pen Tool, `logo.svg` facial expressions/morphing, and `hello`/`hola` handwriting stroke reveal.)*

### Batch 2 — Nested Groups, Selection System & Editor Toolbar
- [x] **Batch 2A — Nested Groups & Multi-Selection:** Introduced native `GroupLayer` (`kind: 'group'`, `parentId`, `childrenIds`, `schemaVersion: 2`), arbitrary nesting, exact 2D SRT composition (`transforms.ts`, `hierarchy.ts`), world-space preserving group/ungroup/reparent across all states with cycle & zero-scale guards, `selection.ts` (`'none' | 'root' | 'layers'`, `Shift+Click`, marquee drag, double-click enter / `Ctrl+Click` deep select, overlapping group+child normalization, honest `Mixed` multi-select inspector), recursive 3-engine runtime/export rendering, and non-destructive v1->v2 migration.
- [x] **Batch 2B — Commands, Duplication, Clipboard & Undo/Redo:** Added centralized shortcut registry (`commands.ts`) with input/dialog/slider/dropdown/Preview isolation with `P` (Pen) enabled in Batch 3, `Alt+Drag` + `Ctrl+D` step-and-repeat displacement (`duplication.ts`), internal + `CAC_LAYERS_V1` clipboard with deterministic cross-project state matching (unmatched source states omitted cleanly), arrow nudges (`1px`/`10px`), and `history.ts` Undo/Redo (`MAX_HISTORY_ENTRIES = 100`) for Batch 2 structural and canvas/inspector edits.
- [x] **Batch 2C — Floating Bottom Editor Toolbar & Viewport Zoom/Pan:** Relocated `Shape`, `Icons`, and `Import SVG` out of `.workbar-center` into a frosted floating bottom `EditorToolbar` above the state dock with Framer Motion active tool pills (`Select V`, `Hand H`, expandable `Shape tools` flyout with `Rectangle R`/`Ellipse O`/`Line L`/`All 27 shapes…`, `Group`/`Ungroup`, `Undo`/`Redo`), plus independent `{ zoom, panX, panY }` (`0.1–8x`) cursor-centered `Ctrl+Scroll` zoom, `Space+Drag`/`Hand` pan, `Fit artwork` (`Shift+1`), and `Zoom to selection` (`Shift+2`) HUD controls with zero leak into Previews or exports.

### Batch 2.2 - Global Iconography & Cursor Standardization
- [x] Consolidated application controls onto the local official Material Symbols Outlined subset and shared typed registry. Verified Select, Pan, Group, Ungroup and the fountain nib. Reused the approved menu animation, official family specimens and the independent artwork renderers. Documented cursor hotspots and adoption rules in the [visual review sheet](iconography-review.html) and [design guide](design.md#button-icons).

### Batch 3 - Pen Tool & Bézier Editing
- [x] Added the Design-only Pen tool (`P`), native `VectorPathLayer` with stable anchors/subpaths, click and Bézier drag drawing, open finish and close-on-start, point editing, four handle modes, exact segment subdivision, geometry history, and standard SVG paths in all three React exporters. See the [manual fixtures](vector-architecture.md#batch-3-manual-acceptance).

### Batch 4 — Per-Layer Timing, Opacity & Vector Animation
- [x] 4A — Interaction timing inheritance, per-layer overrides, group staggering and independent opacity. [Timing semantics](vector-architecture.md#4-per-layer-timing--multi-engine-compatibility-matrix)
- [x] 4B — Native path stroke start, end, offset and direction across preview and exports. The browser benchmark authors and animates two Pen strokes sequentially.
- [x] 4C — State geometry overrides and compatible Bézier morphs with topology diagnostics. CSS and incompatible paths switch geometry between states.
- [x] 4D — Native gradient and paint integration, four authored fixtures in Chromium and WebKit, three-engine exports, and six starter-project builds. [Manual acceptance](vector-architecture.md#batch-4-manual-acceptance)

### Batch 5 — Full CloudStack Fidelity Reconciliation
- [x] Reconstruct CloudStack as 20 editable layers with nested provider groups, separate outline and brand artwork, original Azure gradients, and authored timing and opacity. The Chromium and WebKit checks cover the three export engines, and all six starter projects build. [Side-by-side comparison](cloudstack-comparison.html) · [Manual acceptance](vector-architecture.md#batch-5-cloudstack-manual-acceptance)

### Batch 6 — Advanced Vector Editing & Animated CAC Logo
- [ ] Implement `"Convert to editable layers"` decomposing supported `<g>` and vector shapes (converting `logo.svg` into a `logo` Group containing `A`, `C1`, `C2`, `eye1`, `eye2` `VectorPathLayer`s with `bevel` join & `16px` stroke) while wrapping unsupported SVG features cleanly with explicit limitation badges; author the animated CAC brand logo study as an editable Library template.

## Independent workstream - CAC Cloud & Community

- [x] Record the product direction, proposed technical design, provider constraints and independent C1–C10 milestones. [Cloud architecture](cloud.md) · [Registry and publication](registry.md)
- [ ] Implement C1–C10 on the separate CAC Cloud schedule.

## Independent workstream - CAC Desktop ([desktop.md](desktop.md))
*Maintained independently of web sprint phases without duplicating the shared React/TypeScript frontend, breaking browser compatibility, or altering GitHub Pages builds. Do not install desktop runtime dependencies without explicit milestone approval.*
- [ ] **D1:** Evaluate PWA, Electron (preferred Chromium desktop candidate), and Tauri; record runtime, sandbox preview, and packaging decision.
- [ ] **D2:** Standalone Chromium application shell, offline operation, bundled assets, persistent local storage, and isolated preview child window.
- [ ] **D3:** Native filesystem integration, `.cac` project files, desktop keyboard shortcuts, native export dialogs, and multiple project windows behind platform adapters.
- [ ] **D4:** Windows executable installer, application branding, GitHub Releases distribution, and future automatic update architecture.

## Future roadmap — do not implement in this sprint
- Evaluate GSAP for timeline animation, Lottie for prebuilt animation playback, Three.js for 3D. These have different capabilities; do not present them as interchangeable export engines. Review licensing and architecture first.
- Expressive CAC letter-face brand character: blink, anticipation, squash/stretch, follow-through, contextual reactions and eventual AI design assistant identity.
- AI design assistant/chatbot for component ideation; existing roadmap items such as registry, project persistence/accounts and community publishing remain deferred unless already implemented.

## Definition of done
For each batch: focused checks, desktop/mobile visual review, keyboard and reduced-motion checks as applicable, no regressions to existing state editing or export. Run relevant existing acceptance checks and build. Record actual results and unresolved issues in handoff.md. Do not claim tests not run. No push without authorization.

## Phase 3.5 — Professional Playground Refinement

### Batch 5.1 — Vector animation and editing corrections

Batch 5.1 passed manual acceptance and all 13 verification gates. See the [handoff](../handoff.md) and [manual acceptance fixtures](vector-architecture.md#batch-51-manual-acceptance).

- **Test stability debt.** The full browser suite intermittently failed the Prototype early-hover cancellation and hover re-entry assertions before passing on its third run. Both cases passed in isolation on the Batch 5 baseline and Batch 5.1 build. Preserve the assertions and investigate during Batch 5.2 only if the new work reproduces a regression.

- V shortcut for Selection Tool.
- Progressive nested group selection through successive clicks.
- Native vector anchor-edit entry through multiple clicks.
- Correct Pen Tool completion and cancellation behavior.
- Resume drawing existing open paths from either endpoint.
- Fix unintended opacity interpolation during stroke reveal.
- Fix detached terminal dot artifacts during stroke reveal and retraction.

### Batch 5.2 — Workspace and layer management

Implementation and browser fixtures are tracked in the [handoff](../handoff.md) and [workspace acceptance checklist](vector-architecture.md#batch-52-manual-acceptance).

- Collapsible My Files section above Layers.
- Inline previously worked-on project list.
- Active project highlighting.
- Autosave before switching projects.
- Smooth project switching and drawer collapse.
- Dismiss My Files when interacting outside it.
- Replace Saved/Unsaved pill button with a non-interactive save status indicator and tooltip.
- Correct layer panel stacking so frontmost elements appear at the top.

### Batch 5.3 — Professional design controls

- [x] Native shape and path gradient controls with a selectable stop strip, exact stop editing and Design-only geometry handles.
- [x] Dashed and dotted stroke controls with custom pattern lengths and separate native path reveal.
- [x] Alignment and equal-gap distribution with selection, parent and root artwork references.
- [x] Horizontal and vertical reflection with state-level axis flags, plus world-pivot quarter-turns.

#### Batch 5.3 recovery roadmap

- **5.3R1.** Recovered the interrupted gradient, decorative stroke, alignment and orientation work with focused verification records.
- **5.3R2.** Unified Solid, Linear and Radial in one paint picker, with direct stop editing and the shared canvas handles.
- **5.3R3: Library cards and typography implemented.** The cards share 4:3 previews and aligned title and footer rows. The Cloud Stack helper panel is removed. Headings and the CAC wordmark use natural Google Sans Flex spacing.
- **5.3R4 — Precision inspector implemented.** Cartesian and Transform use compact fields with clear units, property icons and steppers. Review the focused checks and screenshots in the [handoff](../handoff.md).
- **5.3R5.** Drawing board backgrounds persist per project. Reset uses the current palette and the grid and axes adapt to the chosen color.
- **5.3R6.** Final verification completed. All 15 gates passed and Batch 5.3 was manually accepted. See the [regression record](vector-architecture.md#batch-53-regression-record) and [manual checklist](vector-architecture.md#batch-53-manual-acceptance).

### Batch 6 - SVG decomposition

| Assignment | Scope and review outcome |
| --- | --- |
| 6A complete | Convert supported primitives and path commands into native geometry. The focused Chromium and WebKit fixtures passed. [6A architecture](vector-architecture.md#batch-6a-svg-geometry-conversion) |
| 6B.1 ready for manual review | The inspector converts supported paths into one editable hierarchy, with scoped SVG fallbacks and state-aware placement. Focused build, vectors, grouping, exports and both browser engines passed. [Workflow, limits and comparison](vector-architecture.md#batch-6b1-svg-conversion-in-playground) |
| 6B.2 ready for manual review | Whole-artwork Fill and Stroke gradients use the shared picker, state timing and canvas handles. Focused build, export, vector and two-browser checks passed. [Coordinates, compatibility and screenshots](vector-architecture.md#batch-6b2-imported-svg-overrides) |
| 6C ready for manual review | Expressive CAC Logo is the third Library template. The native group reproduces the original neutral artwork and adds editable Hover and Press poses. [Source, timing and focused verification](vector-architecture.md#batch-6c-expressive-cac-logo) |
| 6D manually accepted | All 15 established gates and six SVG checks passed. [Closeout record and manual checklist](vector-architecture.md#batch-6d-final-verification) |

#### 6B imported SVG paint

- Preserve mode retains original SVG paints and gradients. Override mode supports the shared native Solid, Linear and Radial paint controls.
- A uniform imported SVG override uses the entire artwork as its paint reference. Gradients on decomposed native layers remain independently editable. Integrate both with the 6B hierarchy and paint architecture and document unsupported SVG paint behavior.

### Batch 7 — Native typography and text animation

Batch 7 followed UI-05 technical closeout. Native text, the starter font catalog, mixed-script fallback, typography controls, text animation and linked-font exports are implemented. UI-04, UI-05 and Batch 7 await user manual acceptance. Full Google Fonts discovery is proposed in Batch 7R.3. See [handoff](../handoff.md) for verification and manual review.

- **7A.** Native Text Tool with a T shortcut and editable text layers.
- **7B.** Google Fonts catalog and API integration, searchable font selection, style and weight filters, lazy loading and font previews. Keep restricted API credentials out of frontend code.
- **7C.** Multilingual, script-aware font selection for Bengali, Devanagari, Latin and other Google Fonts-supported scripts. Preserve Unicode shaping and provide fallback fonts.
- **7D.** Professional typography controls for size, weight, line height, letter spacing, alignment, wrapping and supported variable-font axes.
- **7E.** Character, word and line animation, typewriter and scrambling. Segment at Unicode grapheme boundaries and preserve complex-script shaping. Evaluate existing Anime.js text utilities and other open-source options.
- **7F.** Font licensing, persistence, export parity and verification closeout.

### Batch 7R - Professional Typography Experience

### UI acceptance corrections and typography sequence

1. **UI-QA-R1** implements narrow viewport reflow, an official Text icon, neutral inline Reset, the persistent gradient spectrum, contextual gradient geometry and shared inline HEX copy. Accepted for progression.
2. **UI-QA-R2** corrects viewport sizing, picker clearance, scalar sliders, desktop precision grids, stroke joins and the title glyph. The board controls editor contrast. Transparent text commits on click-away or Escape with IME safety. Prototype hosts native text animation. Accepted for progression.
3. **7R.3A-P** compacts the Position, Alignment and Appearance sections, moves shared numeric units beside their values, and reserves room for complete stop percentages and HEX values.
4. **7R.3A** adds the simplified full Google Fonts browser with the 13 curated initial families, actual on-demand family specimens, accurate variants, compact script filters, recents, offline states and static-first versioned metadata. Keep authored text out of requests. Preserve the legacy system fallback for existing projects.
5. **7R.3B** adds client-side local TTF, OTF, WOFF and WOFF2 imports, IndexedDB references, variants, collision handling, missing-font recovery and safe hiding. Standalone Preview registers verified bytes over its existing isolated channel. Starter ZIPs include a font manifest and only embed eligible binaries after explicit authorization. WOFF2 axis inspection depends on Brotli support in the browser. Manual acceptance remains pending.
6. **7R.4** adds supported Auto line height, tracking units, fixed-box vertical alignment, Auto width, Auto height and Fixed size, actual font metrics, transform-safe caret and bounds, and solid text Fill with history, state overrides, persistence and export. Preserve legacy appearance and editable Unicode.
7. **7R.4M** adds state typography/variable axes, state enter and exit presets, flex ripple, Text Pressure and compatible content transitions, then verifies them across engines. See [Text Motion](text-motion.md).
   - **7R.4M-A1 checkpoint:** Sparse native text runs, edit rebasing, history and persistence passed focused model and Chromium/WebKit checks. A2 selected-range inspector, state typography, interpolation, range-aware sizing and export verification are pending. Manual acceptance remains pending.
8. **7R.5** closes with comprehensive UI, multilingual typography and three-engine export regression.

The [catalog snapshot, browser history and local font contract](font-catalog.md) are documented. Live hosted font verification remains open behind network access. Geometry and website work stay queued.

| Stage | Proposed outcome |
| --- | --- |
| 7R.1 | Compact typography design approved. |
| 7R.2 | Compact inspector and contextual 13-family picker implemented. Available variants, precision fields, graphical alignment, wrapping and supported axes are exposed. Existing layer opacity stays in Transform. Text paint reaches the inspector once the renderer and exporters support it. |
| 7R.3 | Keep the 13 popular fonts and add full Google Fonts search, real lazy specimens, filters, recents, exact variants and offline status. Publish versioned metadata for static hosting and keep API credentials in CI or on the server. |
| 7R.4 | Add click-created Auto width, drag-created Fixed size, explicit Auto height and transform-safe canvas editing. Retain Unicode, IME behavior, font size independence and legacy project appearance. |
| 7R.5 | Verify cross-browser typography, multilingual editing, animation, persistence and generated Framer Motion, Anime.js and CSS fidelity in TSX, JSX and Starter ZIPs. |

UI-QA-R2 manual review approved progression to the full-catalog milestone. Existing iconography, GEO-01–04, footer and creator About, Pathfinder, export optimization and professional editor polish remain separately tracked.

### Approved post-5.3 UI refinements

**Approved order:** UI-01 → UI-02 → UI-03 → UI-04 → UI-05 → Batch 7A–7F. Native text and multilingual Google Fonts remain the next major feature milestone. Each UI assignment gets focused verification. UI-01 passed manual acceptance. UI-02A reuses its shared color and HEX copy controls. UI-02B branding was authorized independently and is complete.

| Original observation | Status |
| --- | --- |
| Gradient stop styling, integrated opacity, and touch-only removal crosses | UI-01 manually accepted |
| Imported SVG gradient support (correction 2) | Implemented in 6B.2 and verified in 6D |
| Global HEX copy controls | UI-01 manually accepted |
| Empty-selection placeholder and board disclosure, with direct background controls | Implemented in UI-02A |
| Filename editing and save status pills | Implemented in UI-02A |
| Centered empty canvas overlay | Removed in UI-02A |
| Public Library logo cleanup and animated navbar branding (UI-02B) | Implemented and focused checks passed |
| Pull-Cord Lantern Library and editable Playground integration | Implemented; focused checks passed |
| Compact native and SVG Override gradient editing | UI-03A implemented |
| Warm-paper canvas default and matching Design and Preview color | UI-03B implemented |
| Graphical stroke controls, shared Material dropdowns and Prototype field consistency | UI-03C implemented |
| Global numeric scrubbing, steppers and keyboard adjustment | Implemented in UI-04, including inline reset and icon-only Center |

- **UI-01 · Paint picker.** Put selected-stop opacity inside the shared spectrum container. Shorten the gradient track and use contrasting handles, preferably pointed markers. Preserve overlapping-stop selection, drag and track click-to-add. Suppress removal crosses for mouse interaction and show touch removal controls on touch and hybrid devices. Preserve Delete and Backspace on focused stops and the minimum-stop guard. Add a reusable, accessible HEX copy icon button to every color-code input without layout shift. Apply Material Design slider contrast and interaction principles to the specialized multi-stop control. Verify overlapping stops, input-type switching and copy feedback.
- **UI-02A · Workspace cleanup.** Remove the Nothing selected message and Board background disclosure. Expose the swatch, HEX field, copy, eyedropper and spectrum directly after clearing selection, with per-project persistence and theme reset. Retain click-to-edit on the title and remove the dedicated edit action and its reserved space. Place compact Unsaved, Saving, Saved and Save failed pills immediately beside the filename. Animate Saved away after brief confirmation and keep failures visible until resolved. Remove the centered Empty drawing board overlay. Verify editing, successful and failed saves, reset, project switching and reload.
  - Manual acceptance passed. The fixed warm paper default and matching Playground Preview background are tracked in UI-03B. The UI-02A browser checks covered widths of 240, 260, 280, 320 and 375 CSS px. [Workspace screenshots](sandbox:C:/workspace/cac-ui02a/ui-02a-workspace-review.zip)

  - **UI-02B · Navbar branding and Library cleanup — implemented.** Removed Expressive CAC Logo from the public registry while retaining its internal project template and the supplied TSX as an unchanged regression fixture. Integrated the nine authored animation states into `AnimatedCACLogo`, with a shared guarded hover/autoplay controller, randomized 180–240 second idle playback, hidden-tab suspension, reduced-motion fallback, theme-aware visible strokes, and the original static SVG fallback.
  - The instant eye-blink states now preserve the authored `none` and transparent stroke values; only visible strokes are mapped to the active theme color. Both blink closures and reopenings are asserted against the exact reference frames.
  - Verification: `npm run build`, `npm run check:library`, `npm run check:navbar`, and the downloaded starter’s `npm run build` passed. The starter was run in a browser and displayed both eye blinks. The full regression suite was intentionally not run.
  - Changed implementation and checks: `src/components/AnimatedCACLogo.tsx`, `src/ui.tsx`, `src/styles.css`, `src/library/registry.ts`, `src/library/types.ts`, `scripts/fixtures/CACLogoAnimation1.tsx`, `scripts/check-navbar.mjs`, `scripts/check-library.mjs`, and the Library assertions in `scripts/check-browser.mjs`. No saved projects or global export/compiler behavior changed.

- **Pull-Cord Lantern Library integration — implemented.** Added the approved interactive Lantern as the third public Library entry and a native Playground project factory using the existing SVG materialization path. The editable project preserves supported vector geometry, Off/Lit and temporary pull states, authored spring travel/timing, and the original artwork proportions. Unsupported blur/glow content remains SVG fallback; reference-only Web Audio and external callbacks are disclosed rather than claimed as exportable. The reference keeps its own light/dark state; hover alone does not toggle it.
  - Focused verification passed: production build, `check:library`, `check:lantern`, `check:vectors`, and `check:exports`. `check:lantern` covered all three export engines, Chromium and WebKit interactions, reference/native raster parity, reduced motion, responsive Library layout, sound isolation, and fresh editable-project persistence. The full regression suite was not run.
  - Details and limitations: [Pull-Cord Lantern integration](pull-cord-lantern-integration.md). The separate Lantern checkout and its contribution documentation were left read-only.

- **UI-03A · Inspector paint layout.** Compact summaries, stop rows and contextual spectrum and geometry controls share the existing paint model. The three-stop Fill editor measured 394 → 316 px at 320 CSS px, or 625 → 604 px with spectrum and geometry both open.
- **UI-03B · Drawing board.** Design and Playground Preview share a project-specific background with a fixed `#EEEDE7` default. Reset restores warm paper. Grid contrast remains adaptive in Design, and the color stays editor-only.
- **UI-03C · Material selection controls.** Stroke Style, Cap and Join use SVG specimens. MaterialSelect serves Design, Prototype and the Icon dialog. Prototype timing fields align to the same dimensions. Personalize and engine selection retain their specialized controls. UI-03 passed manual acceptance.
- **UI-04 · Global precision and scrubbing.** Extend the compact numeric input across Design, Prototype, paint, stroke, geometry, timing, spring and other editable numeric fields. Retain typing, step buttons and keyboard adjustment. Scrub horizontally from the leading icon or a dedicated handle with property-specific sensitivity, units, precision and validation. Shift is coarse, Alt is fine, Escape cancels and a continuous gesture records one undo entry. Verify text selection, shortcut isolation, project switching and autosave.
  - Implemented and focused checks passed. The shared control covers Design and Prototype numeric properties. Compact paint percentages use their unit as the handle with keyboard adjustment. The curve graphs, Bézier tuple, Selection Colors slider and zoom controls keep their specialized interactions. See the [handoff](../handoff.md#ui-04-checkpoint) for measurements and browser coverage.

  - Apply the inline reset layout everywhere the shared precision input supports inherited values. Use one horizontal row with the property icon, conditional reset icon, numeric value, unit and increment/decrement steppers in that order. Keep field heights equal across default and overridden states. Reset stays beside the property icon and preserves reset, inheritance, mixed-value and undo/redo behavior. Keep the leading property icon available for horizontal scrubbing and isolate reset clicks from scrub gestures.
  - Replace the **Center (0, 0)** text action in **Cartesian Position & Size** with a compact icon-only control using an appropriate official Material Symbol. Preserve centering at `(0, 0)`, the tooltip, keyboard activation and an accessible label.
  - Verify default and overridden fields at actual inspector container widths of 240, 260, 280, 320 and 375 CSS px. Check control order, equal field heights, reset and scrub isolation, and keyboard access to Center. Schedule implementation and verification in UI-04 after Batch 6D.

**UI-05** covers full UI regression and manual acceptance after UI-04.

### Advanced Shape Geometry & Morphing

Proposed placement is after Batch 7 and before Batch 8. Scope remains pending.

- **GEO-01 — Rounded native shapes.** Add corner radius to stars, triangles and applicable polygons. Keep side counts, point counts and inner radius editable. Round convex and concave corners and animate radius per state. Plan independent inner and outer star radii. Prevent overlapping corner segments and invalid geometry.
- **GEO-02 — Variable-topology morphing.** Smoothly animate a 3-point star through 4 and 5 points and back to 3. Calculate compatible intermediate geometry automatically, preserve exact endpoints and original editable shapes, and support interrupted and reversed Smart Animate transitions.
- **GEO-03 — Arbitrary vector and icon morphing.** Verify airplane → heart → airplane. Evaluate Motion's Flubber integration and Anime.js `morphTo`. Prefer shared geometry correspondence across preview and export, preserve the authored geometry, and document unsupported topology and CSS fallback behavior.
- **GEO-04 — Geometry verification.** Verify preview and export across engines, persistence, undo/redo, reduced motion and interruption. Measure performance and dependency impact.

### Upcoming website-shell refinement

Add a responsive footer with CAC navigation, component showcases and useful platform links. Include a compact creator profile with a circular avatar and verified GitHub and LinkedIn links, and plan an About page with expanded creator details. Reuse existing theme tokens, typography and spring animations. Use creator information, profile links and an avatar supplied or confirmed by the user.

### Batch 8 - Advanced vector operations

- Union.
- Subtract.
- Intersect.
- Exclude.
- Flatten.
- Contextual Pathfinder controls in Design inspector.
- Evaluate non-destructive Boolean groups.
- Native compound-path results.
- Path joining and splitting.
- Stroke-to-outline conversion.
- Text-to-outline conversion.
- Correct handling of state-specific topology.

### Batch 9 — Export Compiler Optimization

- Feature-aware runtime generation.
- Only emit required interaction handlers and imports.
- Deduplicate shared geometry and state constants.
- Remove unnecessary rendering elements where safe.
- Visually safe numeric precision.
- Responsive sizing options.
- Appropriate semantic HTML wrappers.
- Readable and production-friendly generated source.
- Preserve functional parity and standalone exports.

### Batch 10 — Professional editor polish

Record additional proposed improvements:

- Smart guides and snapping.
- Layer locking.
- Context menus.
- Numeric expression inputs.
- Keyboard shortcut reference.
- Canvas rulers and guides.
- Project recovery.
- Accessibility.
- Performance for large compositions.

CAC Cloud & Community, CAC Desktop and Motion Studio remain independent workstreams.

Do not implement them during this milestone.
