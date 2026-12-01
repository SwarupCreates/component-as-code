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
- [ ] Replace separate entry/exit delays with one unified `Delay` property per interaction/transition alongside trigger, action, destination, engine, animation, easing, and duration, preserving independent forward/reverse delays and safely migrating distinct legacy state delays without silent loss.

### Batch 3 — Functional Component Library
- [ ] Introduce a typed, static local component registry supporting live interactive preview, Copy TSX, Download TSX, Download ZIP, Preview in new tab (GitHub Pages base-path safe), and Edit in Playground where native schema representation is supported (reusing `codegen`, `starterZip`, `preview`, and `TechStackLogo` with dropdown export controls).

### Batch 4 — New Component: Cloud Stack
- [ ] Integrate `cloud-stack` (`CloudStack.tsx` reference) into the functional Component Library with original Google Cloud / AWS / Azure SVGs, linear gradients, spring `stiffness: 400`, `damping: 35`, staggers (`0 / 0.05 / 0.10`), outline-to-color crossfade, unique gradient IDs (`useId()`), keyboard/touch/reduced-motion accessibility, third-party attribution review, and verified Copy/TSX/ZIP/Preview exports (code-backed first until nested group editing is approved).

### Batch 5 — Edit in Playground and Native Component Templates
- [ ] Enable Edit in Playground with unsaved-work protection, independent cloned instances, schema validation, and incremental native template migration for existing library studies. *Architectural dependency note:* Full native editable conversion of `Cloud Stack` requires capabilities scheduled in Phase 3 (nested layer groups with parent-relative transforms, per-layer stagger/opacity keyframes, and editable SVG gradients); propose minimal group foundation for approval before migrating `Cloud Stack` natively.

### Batch 6 — Verification and Regression Testing
- [ ] Verify end-to-end shape modal/editing/export parity, prototype delay migration/execution, Library/Cloud Stack interactions & runnable exports, native template cloning & isolation, and Phase 1 Personalize regression isolation (`build`, `check:personalize`, `check:exports`, `check:browser`, and focused Batch 1 shape tests).

## Phase 3 — Nested groups (architectural milestone)
- [ ] Retain root component; allow multiple sibling and nested groups containing shapes, icons, SVGs and other groups. Multi-select group/ungroup and drag/drop reparenting in Layers; prevent cycles. Provide accessible alternatives to drag/drop.
- [ ] Group transforms and state-specific animation move children together, preserving local offsets and visual position when grouping/reparenting. Define transform composition, pivots, bounds, z-order, selection, deletion, duplication and undo/redo behavior. Preserve stable IDs and migrate old flat projects.
- [ ] Acceptance scenario: two cards each containing rectangle and icon, nested under root; stacked in Default, separate in Hover, with each card moving as a unit. Verify save/reload, standalone preview and runnable ZIP in supported engines. Review schema/export design before implementing.

## Future roadmap — do not implement in this sprint
- Pen Tool: custom vector paths, anchor points, straight and Bézier segments, handles, open/closed paths, editing and export parity. Build on shape/path model after stabilization.
- Evaluate GSAP for timeline animation, Lottie for prebuilt animation playback, Three.js for 3D. These have different capabilities; do not present them as interchangeable export engines. Review licensing and architecture first.
- Expressive CAC letter-face brand character: blink, anticipation, squash/stretch, follow-through, contextual reactions and eventual AI design assistant identity.
- AI design assistant/chatbot for component ideation; existing roadmap items such as registry, project persistence/accounts and community publishing remain deferred unless already implemented.

## Definition of done
For each batch: focused checks, desktop/mobile visual review, keyboard and reduced-motion checks as applicable, no regressions to existing state editing or export. Run relevant existing acceptance checks and build. Record actual results and unresolved issues in handoff.md. Do not claim tests not run. No push without authorization.
