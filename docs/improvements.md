# CAC — Development backlog

Baseline: user-reported successful independent React ZIP test with Default, Hover and Select states, custom springs and Bézier curves. Preserve existing export and preview behavior. Findings below come from the guided UX walkthrough, not an independent source-code audit. Reconcile with current branch and handoff before implementation; skip completed items.

## Phase 1 — UI polish (next sprint)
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
- [x] Replaced the cramped horizontal engine pills in `PrototypePanel` and `ExportModal` with reusable, accessible `AnimationEngineSelector` (`src/components/AnimationEngineSelector.tsx`) backed by centralized `src/playground/engines.ts` (accommodating future `gsap`, `lottie`, `threejs` without exposing unsupported engines), displaying only the active engine when collapsed alongside a `28–30px` `TechStackLogo`, rotating Material Symbols `chevronDown`, concise descriptions, keyboard navigation, Escape/outside-click dismissal, focus restoration, and reduced-motion support.
- [x] Replaced `animejs` fallback badge in `src/components/TechStackLogo.tsx` with the supplied theme-aware SVG ([C:/Users/srpcr/Downloads/animeJsIcon.svg](C:/Users/srpcr/Downloads/animeJsIcon.svg)): dark theme `#000000` circle / `#FFFFFF` `'a'` / `#EB5049` accent, light theme `#FFFFFF` circle (subtle border) / `#000000` `'a'` / `#EB5049` accent, preserving `inverted` behavior; updated the top-right Playground `Design` mode icon (`src/playground/EditorIcons.tsx` + `src/Playground.tsx`) to Material Symbols `stylus_fountain_pen`.
- [x] Built reusable `AnimatedSegmentedControl` (`src/components/AnimatedSegmentedControl.tsx` + `selectionSpring` in `src/motion.ts`) with per-instance `LayoutGroup` scoping, `wrapSafe` detection, semantic MD3 tokens, and synchronous reduced-motion switching across `Design`/`Preview`, Inspector `Design`/`Prototype`, Export View & `TSX`/`JSX`, `IconsModal` family, `ShapeModal` categories, Library `Card arrangement` / `Component category` / `Component origin`, Personalize `Light`/`Dark`/`System`, and single-row desktop `<nav>` links (`src/main.tsx`).
- [x] Implemented complete State Variant Renaming (`validateStateName` in `src/playground/types.ts`, `CanvasStage.tsx` double-click / `F2` / top-left `.state-rename-btn` / `contextmenu` inline editing, and `PrototypePanel.tsx` State Settings input for both base and variant states), trimming whitespace, rejecting empty/case-insensitive duplicates cleanly without silent overwrites, keeping `isBase` inheritance & stable `state.id` references, fixing `Base · <name>` badges (`PropertiesPanel.tsx` / `PrototypePanel.tsx`), and persisting through reload & serialized metadata exports.
- [x] Verified via `build:pages`, `build`, `check:library`, `check:timing`, `check:shapes`, `check:personalize`, `check:exports`, and `check:browser` (dropdown sync/keyboard/rapid toggle, `animeJsIcon.svg` light/dark polarity, `stylus_fountain_pen`, sliding pill frames & isolation, state renaming/persistence/exports, reduced motion, theme palettes, and `375px` mobile layout).

## Phase 3 — Advanced Vector Editor ([vector-architecture.md](vector-architecture.md))

### Batch 1 — Native SVG Model & Editable Paint Properties
- [ ] Introduce explicit `'none' | 'solid' | 'gradient'` paints, `svgEditMode: 'preserve' | 'override'`, overall layer `opacity`, `strokeLinecap`/`strokeLinejoin`/`strokeMiterlimit`/`strokeDasharray`/`strokeDashoffset`/`fillRule`, and property attribution badges (`Original`, `Inherited`, `Mixed`, `Overridden`, `Preserved`) in `PropertiesPanel`.
- [ ] Seed imported SVG defaults cleanly (fixing `fill="none"` clobbering, broken `strokeWidth=0` on inherited outline SVGs like `logo.svg`, stacked fill/stroke opacities, and missing `nodes` paint transitions across `CanvasStage` & `LiveAnimatedComposition`). Verify against `logo.svg`.

### Batch 2 — Nested Groups & Hierarchical Transformations
- [ ] Introduce `GroupLayer` (`kind: 'group'`) with arbitrary nesting, parent-relative Cartesian coordinates, SRT transform composition across Canvas/Preview/Exports, multi-select group/ungroup preserving visual position, accessible drag/keyboard reparenting with cycle prevention, and non-destructive `schemaVersion: 1 -> 2` project migration.

### Batch 3 — Pen Tool & Bézier Editing
- [ ] Add `Pen` toolbar tool alongside Add Shape, Icons, and Import SVG writing directly into the shared `VectorPathLayer` (`subpaths` + `BezierAnchor` cubic handles). Support click corners, drag handles, close-on-start anchor, open vs closed path fill/stroke rules, `corner`/`smooth`/`mirrored`/`independent` handles, point insert/delete, undo/redo history, state styling, and SVG/React exports.

### Batch 4 — Per-Layer Timing, Opacity & Vector Animation
- [ ] Support per-layer/per-group timing overrides (`delayMs`, `durationMs`, easing/spring) and `opacity` / `strokeDasharray` / `strokeDashoffset` keyframes plus editable `GradientDef` stop storage across `Framer Motion`, `Anime.js`, and `CSS` (enabling withheld gradient sphere and surface honest engine capability warnings where topological morphs or CSS gradient interpolation cannot run seamlessly).

### Batch 5 — Full CloudStack Fidelity Reconciliation
- [ ] Upgrade `createCloudStackProject()` to nested card + icon groups with separate collapsed outline (`#131317` / `#5A5D7B`) and expanded brand-color layers, state opacity crossfades (`100ms` exit / `400ms + 100ms` delay enter), per-card staggers (`0s` GCP, `0.05s` AWS, `0.10s` Azure), Azure SVG linear gradients, `stiffness: 400`, `damping: 35`, and side-by-side parity tests against [CloudStack.tsx](../src/library/fixtures/CloudStack.tsx).

### Batch 6 — Advanced Vector Editing & Animated CAC Logo
- [ ] Implement `"Convert to editable layers"` decomposing supported `<g>` and vector shapes (converting `logo.svg` into a `logo` Group containing `A`, `C1`, `C2`, `eye1`, `eye2` `VectorPathLayer`s with `bevel` join & `16px` stroke) while wrapping unsupported SVG features cleanly with explicit limitation badges; author the animated CAC brand logo study as an editable Library template.

## Independent workstream — CAC Desktop ([desktop.md](desktop.md))
*Maintained independently of web sprint phases without duplicating the shared React/TypeScript frontend, breaking browser compatibility, or altering GitHub Pages builds. Do not install desktop runtime dependencies without explicit milestone approval.*
- [ ] **D1:** Evaluate PWA, Electron (preferred Chromium desktop candidate), and Tauri; record runtime, sandbox preview, and packaging decision.
- [ ] **D2:** Standalone Chromium application shell, offline operation, bundled assets, persistent local storage, and isolated preview child window.
- [ ] **D3:** Native filesystem integration, `.cac` project files, desktop keyboard shortcuts, native export dialogs, and multiple project windows behind platform adapters.
- [ ] **D4:** Windows executable installer, application branding, GitHub Releases distribution, and future automatic update architecture.

## Future roadmap — do not implement in this sprint
- Pen Tool: custom vector paths, anchor points, straight and Bézier segments, handles, open/closed paths, editing and export parity. Build on shape/path model after stabilization.
- Evaluate GSAP for timeline animation, Lottie for prebuilt animation playback, Three.js for 3D. These have different capabilities; do not present them as interchangeable export engines. Review licensing and architecture first.
- Expressive CAC letter-face brand character: blink, anticipation, squash/stretch, follow-through, contextual reactions and eventual AI design assistant identity.
- AI design assistant/chatbot for component ideation; existing roadmap items such as registry, project persistence/accounts and community publishing remain deferred unless already implemented.

## Definition of done
For each batch: focused checks, desktop/mobile visual review, keyboard and reduced-motion checks as applicable, no regressions to existing state editing or export. Run relevant existing acceptance checks and build. Record actual results and unresolved issues in handoff.md. Do not claim tests not run. No push without authorization.
