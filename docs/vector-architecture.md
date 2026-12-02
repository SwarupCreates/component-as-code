# CAC Native Vector, Grouping & Animation Architecture

- **Status.** Phase 3 Batches 1–3 are implemented. SVG paint, nested grouping, selection, viewport and history support native path drawing and point editing. Batch 3 adds layer-local Bézier geometry and shares the vector rendering path across Design, Live Preview and standalone exports. Per-layer timelines and morphing, CloudStack reconciliation and SVG-to-layers decomposition remain in Batches 4–6.

## 1. Root-Cause Findings from Current SVG Pipeline

Tracing `logo.svg` (`<g id="logo">` + 5 paths `A`, `C1`, `C2`, `eye1`, `eye2` with `stroke="black"`, `stroke-width="16"`, `stroke-linejoin="bevel"`, and root `fill="none"`) across the editor reveals both intended behavior and real bugs:

| Layer / Stage | Observed File & Lines | Diagnosis |
| --- | --- | --- |
| Import parser | [svgToReact.ts](../src/playground/svgToReact.ts#L410-L471) | `parseSvgToGraphic` preserves DOM tags, IDs, `strokeWidth`, `strokeLinejoin`, and lifts root `fill="none"` onto a wrapper `<g>`, setting `preserveColors: true`. Paths live inside an opaque `graphic.nodes` tree inside one atomic `kind: 'icon'` layer. |
| Data model | [types.ts](../src/playground/types.ts#L34-L96) | `ComponentState.layers` indexes only top-level `layer.id`s. Individual paths inside `<g id="logo">` have no layer IDs, selection targets, or state overrides. `LayerProps` lacks overall `opacity`, `strokeLinecap`, `strokeLinejoin`, `strokeDasharray`, and `fillRule`. |
| Inspector | [PropertiesPanel.tsx](../src/playground/PropertiesPanel.tsx#L533-L607), [L895-L933](../src/playground/PropertiesPanel.tsx#L895-L933) | When `preserveColors === true`, `PropertiesPanel` still renders active Fill, Fill opacity, Stroke, Stroke opacity, and Stroke thickness controls even though `CanvasStage` and `LiveAnimatedComposition` skip overrides. It also labels imported SVGs `"Symbol · <name>"` alongside `"Change Material Symbol"`. |
| Override renderer | [renderGraphicNodes.ts](../src/playground/renderGraphicNodes.ts#L53-L66), [svgToReact.ts](../src/playground/svgToReact.ts#L645-L660) | Even when `preserveColors` is unchecked: (1) `handleImportSvg` seeds `createIconDefaults()` (`fill: '#df5936'`, `strokeWidth: 0`) rather than parsed artwork paints; (2) when inherited `fill="none"` is true and `strokeWidth === 0`, `renderGraphicNodes` routes `overrideColors.fill` into `stroke` and leaves original `strokeWidth={16}` intact—making `0px` thickness unable to hide stroke; (3) `fill="none"` is locked on all child shapes, so `Fill` edits cannot fill stroke-only SVGs; (4) original `strokeOpacity`/`fillOpacity` attributes stack on top of `rgba()` overrides. |
| Preview parity | [LiveAnimatedComposition.tsx](../src/playground/LiveAnimatedComposition.tsx#L104-L162), [L553-L560](../src/playground/LiveAnimatedComposition.tsx#L553-L560) | When `graphic.nodes?.length` exists (all imported SVGs), `StaticLayerArtwork` renders non-animated SVG nodes across Framer Motion, Anime.js, and CSS previews, while [codegen.ts](../src/playground/codegen.ts#L357-L363) injects hardcoded `var(--cac-export-transition, 250ms ease)` transitions regardless of interaction easing/springs. |

## 2. Canonical Native Vector Schema (`schemaVersion: 2`)

Upgrade `ComponentProject` with `schemaVersion?: 1 | 2` (`migrateProjectToV2` preserving all `v1` flat projects non-destructively):

### 2.1 Shared Paint & Opacity Primitives
- **Explicit paint union** replacing implicit hex/stroke-0 coupling:
  - `VectorPaint = { kind: 'none' } | { kind: 'solid'; color: string; opacity: number } | { kind: 'gradient'; gradientId: string; opacity: number }`
  - `fill="none"` and `stroke="none"` stay semantically `'none'` until explicitly changed by the user; zero `strokeWidth` actually hides stroke rather than inheriting stale attributes.
- **Extended styling props on `LayerProps` & `GroupProps`:**
  - `opacity: number` (`0..1`, default `1`) applied to any group, shape, vector path, or SVG asset.
  - `strokeLinecap?: 'butt' | 'round' | 'square'`, `strokeLinejoin?: 'miter' | 'round' | 'bevel'`, `strokeMiterlimit?: number`, `strokeDasharray?: number[]`, `strokeDashoffset?: number`, `fillRule?: 'nonzero' | 'evenodd'`.
- **Shared Gradient Definitions (`ComponentProject.defs`):**
  - Scoped `GradientDef` (`linear` / `radial`, coordinates, `gradientUnits`, stop array `{ id, offset, color, opacity }[]`) prefixed per component instance via `useId()` across Canvas, Preview, Exports, and multi-instance rendering.

### 2.2 Hierarchical Layer Tree & Shared Vector Path Model
Unify shapes, imported SVG artwork, and future Pen Tool drawings under one discriminated `LayerBase` union rendered symmetrically by `CanvasStage`, `LiveAnimatedComposition`, and `codegen.ts`:

1. **`GroupLayer` (`kind: 'group'`)**: `{ id, name, kind: 'group', visible, locked?, childrenIds: string[], clipToBounds? }`. Stores parent-relative `{ x, y, rotation, scale, opacity }` per state and per-layer timing overrides. Grouping/ungrouping preserves visual world-space placement via inverse 2D affine SRT transform compensation; cycle prevention guards drag-and-drop and keyboard reparenting.
2. **`ShapeLayer` (`kind: 'shape'`)**: Preserves existing 27 procedural primitives from [shapes.ts](../src/playground/shapes.ts), gains `opacity`, stroke caps/joins/dash, and gradient fills.
3. **`VectorPathLayer` (`kind: 'path'`)** is the canonical model for Pen drawings and future decomposed SVG paths.
   - `geometry` stores a centered local frame `{ width, height }` and `fillRule`. SVG `viewBox` is derived.
   - `geometry.subpaths: VectorSubpath[]` stores `{ id, closed: boolean, anchors: BezierAnchor[] }`. Each anchor stores `{ id, x, y, inHandle?, outHandle?, handleMode }`. Handles are relative `{ dx, dy }` offsets. Modes are `corner`, `smooth`, `mirrored` and `independent`.
   - Compiles deterministically to SVG `d` strings (`M`/`L`/`C`/`Z`) with cubic Bézier fidelity; supports open stroked paths (`fill: { kind: 'none' }`) and closed filled/stroked paths across all renderers.
4. **`SvgAssetLayer` (`kind: 'svg'`, migrating `kind: 'icon'`)**:
   - Retains `graphic: SvgGraphic` for Material Symbols, multi-stop preserved assets, and unsupported SVG fallback subtrees (`<filter>`, `<pattern>`, `<mask>`, `<textPath>`, complex `<style>` animations).
   - **Explicit `svgEditMode: 'preserve' | 'override'`:**
     - **Mode 1 — Preserve original SVG (`'preserve'`):** Renders sanitized artwork identically; Inspector disables/hides inactive Paint inputs and shows an explicit `"Preserving original artwork"` status badge with actions to switch to Override or Convert to layers.
     - **Mode 2 — Global style overrides (`'override'`):** Seeds initial Inspector paint values from the imported SVG (`logo.svg` seeds `fill: none`, `stroke: #000000`, `strokeWidth: 16`, `strokeLinejoin: bevel`), communicates per-property status (**Original**, **Inherited**, **Mixed**, **Overridden**, **Preserved**), and applies clean React props (stripping conflicting `fillOpacity`/`strokeOpacity`/`style` declarations when overridden).
     - **Mode 3 — Decompose to native hierarchy (`"Convert to editable layers"`):** Converts `<g>` elements into `GroupLayer`s and supported `<path>`/`<rect>`/`<circle>`/`<ellipse>`/`<line>`/`<polyline>`/`<polygon>` elements into `VectorPathLayer` / `ShapeLayer` children with parent-relative transforms (keeping any unsupported subtree cleanly wrapped in a read-only `SvgAssetLayer` child with a limitation badge instead of dropping or corrupting artwork).

## 3. Native Pen Tool Integration

Batch 3 uses additive schema v2. `kind: 'path'` stores a canonical `VectorGeometry` with a centered local frame, fill rule and ordered subpaths. Each path layer uses the same per-state transform, dimensions, paint and opacity as other CAC layers. A subpath retains direction and its centerline. Coordinates use the editor’s Cartesian Y axis and invert only when compiling SVG. Compound paths with both open and closed contours render the open contours separately so SVG’s implicit closing fill stays off their strokes. Width and height scale the local frame independently. Fit and group bounds use cubic extrema.

- Toolbar entry alongside **Add shape**, **Icons**, and **Import SVG** (`Pen` tool mode toggle in Playground Design view).
- Interactive canvas overlay operating directly on `VectorPathLayer.subpaths`:
  - Click adds corner anchor; click-and-drag sets mirrored cubic Bézier handles (`outHandle`, inverse `inHandle`); `Alt`/modifier or Inspector switches handles to `corner | smooth | mirrored | independent`.
  - Clicking the start anchor closes the subpath once it has three distinct points. Enter finishes a valid open path with no fill. Escape or switching tools discards an unfinished draft. Each completed drawing is one history entry.
  - Point edit sub-mode supports dragging anchors/handles, inserting points along segments, deleting anchors, and state-local paint/opacity/transform overrides via the Batch 2 `history.ts` undo/redo stack (extended to anchor/handle edits in Phase 3 Batch 3; cross-project paste maps Base and trimmed case-insensitive state names while cleanly omitting unmatched source states).
  - Exports directly as standard `<path>` / `<motion.path>` / Anime.js `<path>` geometry identical to decomposed SVG layers—zero separate canvas or exporter pipeline.

### Batch 3 manual acceptance

| Fixture | Steps and expected result |
| --- | --- |
| Open handwriting | Press P, then mix clicks and drags to trace a stroke. Enter leaves a stroke-only layer. Press V, double-click the path, select an anchor and drag a handle. Undo restores the previous curve in one step. |
| Closed shape | Add three or more anchors, drag at least one, and click the first anchor with the closure cursor visible. Edit fill, cap, join and fill rule. In point mode, click a segment to insert an anchor without changing the curve. Alt-click or Delete removes an anchor when enough points remain. |
| Nested paths | Group two paths, rotate and scale the group, then group it again. Zoom in and choose Edit points from the child inspector. Drag an anchor, then exit point mode and duplicate or copy and paste the layer. Verify geometry on reload. |
| State styles | Author Default and Hover with differing path paint, opacity and rotation. Add a hover interaction in Prototype. Compare Live Preview with Preview in New Tab under Motion, Anime.js and CSS. |

The Pen currently creates one layer per completed drawing. The underlying model and renderers support multiple contours per layer. The vector fixture exercises that case. State-specific geometry, stroke reveal and SVG decomposition are deferred. Browser coverage starts from a blank board and uses real pointer and keyboard events. [Browser fixtures](../scripts/check-native-path-browser.mjs)

## 4. Per-Layer Timing & Multi-Engine Compatibility Matrix

Add optional `layerTransitions?: Record<string, Partial<Pick<TransitionConfig, 'delayMs' | 'durationMs' | 'easing' | 'spring' | 'bezier'>>>` on `ComponentState` (or per-interaction layer timing map) so individual layers/groups (such as CloudStack's `0s` / `0.05s` / `0.10s` card staggers and `0.1s` / `0.4s` opacity fades) compose smoothly on top of the active transition rule.

| Capability | Design & Preview | Framer Motion Export | Anime.js Export | CSS Export | Honest Handling When Unsupported |
| --- | --- | --- | --- | --- | --- |
| Nested `GroupLayer` transforms | Full SRT composition | Nested `<motion.div>`/`<motion.g>` | Nested `<div ref>` + `animate()` | Nested `<div>` CSS transforms | Fully supported across all 3 engines |
| Layer/group `opacity` & stroke caps/joins/dash | Live preview | `<motion.div opacity>` / `<motion.path>` | `animate(el, { opacity, strokeDashoffset })` | CSS `opacity` + `transition` | Fully supported across all 3 engines |
| Per-layer stagger `delayMs` / `durationMs` | Live preview | Per-element `transition` prop | Per-element `delay` / `duration` | Per-element `transition-delay` / `duration` | Fully supported across all 3 engines |
| Path geometry morphing (`d`) | Live preview | Interpolated `d` when command topology matches; snap otherwise | Topologically matched `animate({ d })`; `setAttribute` fallback | Not natively interpolatable across arbitrary strings | Inspector + Export note states instant snap on mismatched topology or CSS target |
| Linear / radial gradient stops & transitions | Live preview + Inspector stops | `useId()` `<linearGradient>`; interpolated stops if stop counts match | `useId()` defs; Anime stop attribute animation | `useId()` defs; discrete swap on gradient states | Documented badge in Export when CSS swaps gradient stops discretely |

## 5. Selection Colors, Paint Mode Discipline & State-Specific SVG Styling (Implemented in Batch 1)

- **Figma-inspired Selection Colors ([SelectionColorsSection.tsx](../src/playground/SelectionColorsSection.tsx), [svgPaint.ts](../src/playground/svgPaint.ts)):** When an imported SVG (`sourceKind: 'svg'`) is in `'preserve'` mode, `extractSvgPaintSlots` discovers distinct `fill`, `stroke`, and referenced `<linearGradient>`/`<radialGradient>` `stop` paint slots keyed by deterministic slot IDs (keeping shared multi-path paints grouped and isolating `fill="none"` without hijacking strokes). The Inspector renders per-slot HEX, color spectrum, eyedropper, opacity `%`, `None` toggle (for fills/strokes), per-slot reset, and `Reset all`, propagating edits cleanly across Canvas, Thumbnails, Live Preview, and TSX/JSX exports.
- **Explicit `'preserve'` vs `'override'` separation & `logo.svg` bug fixes ([renderGraphicNodes.ts](../src/playground/renderGraphicNodes.ts), [svgToReact.ts](../src/playground/svgToReact.ts)):** When `'preserve'` is active, inert uniform Fill/Stroke inputs are hidden and `"Change Material Symbol"` is hidden for imported SVGs (`isImportedSvgGraphic`). Switching to `'override'` seeds Fill (`'none'` when absent), Stroke, proportional Thickness, Cap, and Join directly from the imported SVG (never overwriting with `#df5936`/`0` placeholders), fixes `strokeWidth: 0` so strokes hide reliably (`stroke="none" stroke-width="0"`), allows explicit Fill recoloring even when root `fill="none"` is present, eliminates duplicate `fill-opacity`/`stroke-opacity` multiplication, and preserves original multi-color/gradient metadata when toggling back to `'preserve'`.
- **State-specific SVG paint overrides & crossfades ([LiveAnimatedComposition.tsx](../src/playground/LiveAnimatedComposition.tsx), [codegen.ts](../src/playground/codegen.ts)):** States resolve `svgEditMode`, Selection Color overrides, and uniform paint overrides independently. Mixed-mode SVGs (e.g. `CloudStack` Collapsed `#131317` / `#5a5d7b` uniform outline <-> Expanded multi-color/gradient brand artwork) share one deduplicated `<defs>` subtree (`nodeFilter: 'defs-only'`) and smoothly crossfade `preserve` and `override` visual `<g>` layers across **Framer Motion**, **Anime.js**, and **CSS** with authored state transition timing.

## 6. Future Vector Animation Acceptance Benchmarks (Batches 2–6)

1. **Expressive Animated CAC Brand Logo (`logo.svg` -> Batches 2, 4, 6):** Keeping Batch 1's bevel strokes (`strokeWidth: 16`, `strokeLinejoin: 'bevel'`) and clean root `fill="none"`, future vector hierarchy (`"Convert to editable layers"` -> `<g id="logo">` + child `VectorPathLayer`s `A`, `C1`, `C2`, `eye1`, `eye2`) will unlock per-path origin transforms, eye blinking, anticipation/squash-stretch, expressive facial poses, and path morphing (`d`) across states.
2. **Calligraphic Stroke-Reveal Lettering (Apple `hello` / `hola` handwriting benchmark -> Batches 3–4):** Authoring open single/multi-stroke Bézier paths with normalized `pathLength` / `stroke-dasharray` and `stroke-dashoffset` keyframes and custom cubic/spring timing curves across **Framer Motion**, **Anime.js**, and **CSS** exports.

## 7. Security & Isolation Guarantees Retained
- Strict SVG tag/attribute allowlist, `on*` removal, CSS `@import`/`expression()`/`javascript:` sanitization, `<image>` `data:image/*` restriction, zero external network fetches (`check:browser` + `check:exports`), unique `useId()` ID scoping per component instance, CSP opaque-origin isolation in `export-preview.html`, and strict separation from CAC Personalize chrome themes.
