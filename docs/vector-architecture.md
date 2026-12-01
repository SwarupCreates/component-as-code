# CAC Native Vector, Grouping & Animation Architecture (Proposed)

- **Status:** Approved for planning only (Phase 2 Batch 5.1 UI refinements complete; Phase 3 Batches 1–6 pending implementation approval). Do not implement runtime schema changes until each batch is explicitly authorized. Nested hierarchical grouping (`GroupLayer`) remains strictly scoped to **Phase 3 Batch 2** with no Batch 5.1 workaround.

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
3. **`VectorPathLayer` (`kind: 'path'`)**: **Shared by BOTH decomposed SVG paths AND Pen Tool drawings**:
   - `viewBox?: string` / local geometry frame `{ width, height }`, `fillRule`.
   - `subpaths: VectorSubpath[]`, each `{ id, closed: boolean, anchors: BezierAnchor[] }` where `BezierAnchor` stores `{ id, x, y, inHandle?: { dx, dy }, outHandle?: { dx, dy }, handleMode: 'corner' | 'smooth' | 'mirrored' | 'independent' }`.
   - Compiles deterministically to SVG `d` strings (`M`/`L`/`C`/`Z`) with cubic Bézier fidelity; supports open stroked paths (`fill: { kind: 'none' }`) and closed filled/stroked paths across all renderers.
4. **`SvgAssetLayer` (`kind: 'svg'`, migrating `kind: 'icon'`)**:
   - Retains `graphic: SvgGraphic` for Material Symbols, multi-stop preserved assets, and unsupported SVG fallback subtrees (`<filter>`, `<pattern>`, `<mask>`, `<textPath>`, complex `<style>` animations).
   - **Explicit `svgEditMode: 'preserve' | 'override'`:**
     - **Mode 1 — Preserve original SVG (`'preserve'`):** Renders sanitized artwork identically; Inspector disables/hides inactive Paint inputs and shows an explicit `"Preserving original artwork"` status badge with actions to switch to Override or Convert to layers.
     - **Mode 2 — Global style overrides (`'override'`):** Seeds initial Inspector paint values from the imported SVG (`logo.svg` seeds `fill: none`, `stroke: #000000`, `strokeWidth: 16`, `strokeLinejoin: bevel`), communicates per-property status (**Original**, **Inherited**, **Mixed**, **Overridden**, **Preserved**), and applies clean React props (stripping conflicting `fillOpacity`/`strokeOpacity`/`style` declarations when overridden).
     - **Mode 3 — Decompose to native hierarchy (`"Convert to editable layers"`):** Converts `<g>` elements into `GroupLayer`s and supported `<path>`/`<rect>`/`<circle>`/`<ellipse>`/`<line>`/`<polyline>`/`<polygon>` elements into `VectorPathLayer` / `ShapeLayer` children with parent-relative transforms (keeping any unsupported subtree cleanly wrapped in a read-only `SvgAssetLayer` child with a limitation badge instead of dropping or corrupting artwork).

## 3. Native Pen Tool Integration

- Toolbar entry alongside **Add shape**, **Icons**, and **Import SVG** (`Pen` tool mode toggle in Playground Design view).
- Interactive canvas overlay operating directly on `VectorPathLayer.subpaths`:
  - Click adds corner anchor; click-and-drag sets mirrored cubic Bézier handles (`outHandle`, inverse `inHandle`); `Alt`/modifier or Inspector switches handles to `corner | smooth | mirrored | independent`.
  - Clicking start anchor closes subpath (`closed: true`); pressing `Enter`/`Escape` finishes an open path (`closed: false` with `fill: { kind: 'none' }`).
  - Point edit sub-mode supports dragging anchors/handles, inserting points along segments, deleting anchors, and state-local paint/opacity/transform overrides via an app-level undo/redo history stack (Phase 3 Batch 3).
  - Exports directly as standard `<path>` / `<motion.path>` / Anime.js `<path>` geometry identical to decomposed SVG layers—zero separate canvas or exporter pipeline.

## 4. Per-Layer Timing & Multi-Engine Compatibility Matrix

Add optional `layerTransitions?: Record<string, Partial<Pick<TransitionConfig, 'delayMs' | 'durationMs' | 'easing' | 'spring' | 'bezier'>>>` on `ComponentState` (or per-interaction layer timing map) so individual layers/groups (such as CloudStack's `0s` / `0.05s` / `0.10s` card staggers and `0.1s` / `0.4s` opacity fades) compose smoothly on top of the active transition rule.

| Capability | Design & Preview | Framer Motion Export | Anime.js Export | CSS Export | Honest Handling When Unsupported |
| --- | --- | --- | --- | --- | --- |
| Nested `GroupLayer` transforms | Full SRT composition | Nested `<motion.div>`/`<motion.g>` | Nested `<div ref>` + `animate()` | Nested `<div>` CSS transforms | Fully supported across all 3 engines |
| Layer/group `opacity` & stroke caps/joins/dash | Live preview | `<motion.div opacity>` / `<motion.path>` | `animate(el, { opacity, strokeDashoffset })` | CSS `opacity` + `transition` | Fully supported across all 3 engines |
| Per-layer stagger `delayMs` / `durationMs` | Live preview | Per-element `transition` prop | Per-element `delay` / `duration` | Per-element `transition-delay` / `duration` | Fully supported across all 3 engines |
| Path geometry morphing (`d`) | Live preview | Interpolated `d` when command topology matches; snap otherwise | Topologically matched `animate({ d })`; `setAttribute` fallback | Not natively interpolatable across arbitrary strings | Inspector + Export note states instant snap on mismatched topology or CSS target |
| Linear / radial gradient stops & transitions | Live preview + Inspector stops | `useId()` `<linearGradient>`; interpolated stops if stop counts match | `useId()` defs; Anime stop attribute animation | `useId()` defs; discrete swap on gradient states | Documented badge in Export when CSS swaps gradient stops discretely |

## 5. Selection Colors, Paint Mode Discipline & State-Specific SVG Styling (Batch 1 Extension)

- **Figma-inspired Selection Colors panel (Phase 3 Batch 1):** When an imported SVG (`SvgAssetLayer`) in `'preserve'` mode—or any vector selection—contains distinct discovered fill/stroke paints, Inspector surfaces a compact **Selection Colors** list showing each detected swatch alongside its color/opacity editor and per-swatch / **"Reset all colors"** restore actions. Users can recolor individual discovered colors across multi-color SVGs without destroying internal contrast or losing the original artwork mapping.
- **Explicit `'preserve'` vs `'override'` separation & `strokeWidth: 0` fix:** Uniform global **Fill / Stroke** inputs are disabled or clearly gated while `'preserve'` mode is active so edits never appear interactive yet silent. Switching to `'override'` explicitly seeds Inspector values from the SVG (`logo.svg` seeds `fill: none`, `stroke: #000000`, `strokeWidth: 16`, `strokeLinejoin: bevel`), allows zero `strokeWidth: 0` to truly suppress inherited strokes, and distinguishes **path-stroke editing** (styling vector strokes directly) from **silhouette outline effects** (outer contour wrapping the combined graphic).
- **State-specific SVG paint overrides & crossfades:** Each state can independently override Selection Color mappings or uniform override paints and animate paint/opacity transitions cleanly across **Framer Motion**, **Anime.js**, and **CSS**, enabling authentic state contrasts (for example `CloudStack`'s Collapsed `#131317` / `#5A5D7B` dark outline motif vs Expanded multi-color gradient brand icons) without duplicating layers manually (paired with full hierarchical groups in **Phase 3 Batch 2** and per-layer staggers in **Batch 4–5**).

## 6. Security & Isolation Guarantees Retained
- Strict SVG tag/attribute allowlist, `on*` removal, CSS `@import`/`expression()`/`javascript:` sanitization, `<image>` `data:image/*` restriction, zero external network fetches (`check:browser` + `check:exports`), unique `useId()` ID scoping per component instance, CSP opaque-origin isolation in `export-preview.html`, and strict separation from CAC Personalize chrome themes.
