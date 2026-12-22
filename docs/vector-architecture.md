# CAC Native Vector, Grouping & Animation Architecture

## GEO-01 - Non-destructive corners

LayerProps retains cornerRadius in pixels and adds optional cornerRadii keyed by vertex and cornerSmoothing in [0,1]. Absent metadata preserves legacy box and path rendering, including unused historical radius values on polygons. The uniform editor writes a radius and an empty override map. A secondary individual edit merges sparse keys over the base map. No schema rewrite. Primitive keys include shape, point count and perimeter index, so a changed count cannot reuse an unrelated override. Returning to that count restores matching entries. Pen contours use their authored anchor IDs.

[Shape resolution](../src/playground/shapes.ts) reads only the editor's own closed line-command perimeters, including rectangles, triangles, quadrilaterals, regular polygons, stars and crosses. [Fillets](../src/playground/corners.ts) expand eligible vertices into three temporary knots. For interior half-angle theta the circular tangent distance is radius times cot(theta). Two equal cubic arcs approximate the circle. Smoothing extends tangent coverage by up to 60% and moves the middle handles toward the tangent lines. At full smoothing the first two control points lie on the edge for zero entry curvature. The midpoint follows the circular reference unless space constrains the cut. The same construction works at reflex corners without reversing winding.

Cuts use at most half each incident edge. Custom paths also limit cuts by half the distance to nonincident segments, using conservative control bounds for cubics. A nearby cubic can therefore suppress a fillet. Degenerate, collinear, smooth, open and curve-adjacent nodes stay untouched. Zero-radius knots preserve compatible commands without moving the original vertex. Custom radii use local vector units before nonuniform fitting. Original geometry remains the edit, selection and hit-test reference. These guards do not repair previously intersecting contours or guarantee intersection-free arbitrary animated morphs. Imported artwork, circles, ellipses and fixed curved primitives are excluded.

## DES-STROKE-01

LayerProps.strokeAlignment is an optional inner, center or outer value. Normal layer patches provide sparse inheritance, history and duplication. Missing means Center with legacy box borders and shape insets preserved. Explicitly aligned closed primitives use their full geometry without pen padding. Native path anchors do not move. Open or mixed open/closed paths stay centered. SVG imports retain their own paint.

The shared rendering resolver doubles only the drawing pen for one-sided strokes. NativePaintLayers paints through an instance-local luminance mask referencing the canonical closed path with its fill rule, independent of fill opacity. Outer inverts that silhouette. Mask bounds cover state extents and stroke clearance. Dash caps use the expanded pen and can meet on very short gaps. Concave insets can meet in narrow regions. Selection, layout and hit testing retain authored bounds. Future rounded geometry belongs in the existing path producer.

GlyphStroke retains native HTML text and uses pointer-inert, accessibility-hidden copies of the same runs to isolate a WebKit text outline by luminance and tint it. Only solid glyph strokes are offered. Editing shows the live text without the overlay. Fixed text frame overflow remains clipped. Color emoji, decorations, complex-script fallback, extreme stroke widths and every font/browser combination are unverified.

## DES-STYLE-01 and UI-CANVAS-01

Only insertion calls closedArtworkPaint. Legacy definitions remain intact for templates, missing-property resolution and recovery. Closed shapes retain their definition width, closed Pen paths use 3 px, open paths retain existing ink. Never infer new colors on load.

Render the selected frame after the sibling stack, outside group filters. Use root-relative layer transforms, scale its dimensions into screen pixels and counter-scale the frame to keep stroke and handles constant. Use the same basis for combined and component-root bounds. Selection, pointer handling and authored geometry stay distinct.

Historical references below to **Preview in New Tab** describe the former public workflow. UI-QA-R4 uses Playground Preview for manual playback and the isolated harness for automated generated-code checks.

## Layer and group effects

DES-EFX-01 extends schema v3 with optional ordered LayerProps.effects. An absent base list means no effect. A variant inherits the base list until edited, when its complete list becomes explicit. An empty override removes inherited effects. Each [drop shadow](../src/playground/effectModel.ts) has a stable layer-scoped ID, visibility, local X and Y in ±512 px, blur 0–128 px, signed spread ±64 px, six-digit RGB color and opacity 0–1. Existing documents need no rewrite. Invalid, duplicate-ID or unrecognized effect lists fail document normalization so unreadable entries stay recoverable. Copies retain slot correspondence across variants under a different layer ID.

[LayerEffects](../src/playground/LayerEffects.tsx) composites actual rendered alpha inside the layer transform. Each drop shadow starts with SourceAlpha, optionally dilates or erodes it, blurs at half the authored blur radius, offsets, colors and masks it. feMerge puts the original over all independent shadows. No shadow takes a sibling shadow as input. A group's source includes its combined descendants and their visible effects. Ungroup is blocked while any variant carries group effects, including hidden shadows. Remove those explicitly first. Child effects remain with their layers.

DES-EFX-02A reuses the v3 slot and validation limits for drop-shadow, inner-shadow, layer-blur and background-blur. Layer blur consumes the previous SVG result. Inner shadow uses inverted mask coverage, SourceAlpha clipping and atop compositing. Background blur uses an SVG replacement filter on composited earlier siblings, masked to the transformed closed shape. Selection chrome moves outside the filtered root while a backdrop slot exists. See [limits and ordering](effects.md).

React useId scopes filter references. A pointer-inert expanded surface compensates for WebKit clipping nested SourceGraphic at the original border. The inner coordinate plane retains the authored dimensions. Padding includes blur, offset, spread, strokes and transformed descendant overflow across states. Artwork hit bounds and selection handles stay separate. Extreme overshooting transforms, content outside declared SVG viewports and large filter surfaces remain subject to browser bounds and resource limits. Spread uses SVG morphology, so fractional values may render in pixel steps.

The shared driver timing string feeds a Web Animations clock sampled during Smart Animate. Matched IDs interpolate offsets, blur, signed spread, sRGB and opacity from the current frame. Blur stays nonnegative, channels and alpha stay in range. Missing or hidden shadows fade through zero alpha and blurs through zero radius. Type changes and reordered common IDs switch discretely. Reduced motion, instant transitions or unavailable timing support apply destinations directly. Retargeting cancels the prior clock and animation frame. The final frame uses exact authored values. No animation samples enter history or persistence.

## Unified Motion and Morphing

Use one semantic timing model across position, rotation, scale, opacity, Fill and stroke, vector and SVG/icon geometry, and typography. Keep authored source and destination values, property-specific interpolation, common progress/timing, and engine execution separate. Quick, Gentle, Bounce, Spring, custom cubic Bézier, duration, delay, stagger and per-layer overrides apply through the same controls. A single transition can animate multiple compatible properties. Preserve interruption, reversal and reduced motion. Clamp spring overshoot where the property requires it, including verified font bounds and opacity. Keep intermediate geometry valid and restore exact authored endpoints. Surface engine-specific physics and fallbacks explicitly.

Compatible variable fonts interpolate verified axes on editable whole layers or selected ranges. 7R.4M-C reuses transition endpoints and common timing for whole-text, character, word and proximity scopes. See the [interaction scope roadmap](roadmap.md#7r4m-c-interaction-scopes).

Static glyph morphing is research-dependent. Evaluate Thin ↔ Bold and Regular ↔ Italic using derived outlines from authorized font assets. Study shaping before extraction, contour correspondence, topology checks, normalization, holes and counters, baseline and advance alignment, valid intermediate geometry, interruption, licensing and export cost. Keep native text editable and derive outlines only for compatible playback. Provide explicit discrete or crossfade fallbacks and retain native shaping for complex scripts including Bengali. Coordinate ENG, INT-01, 7R.4M and GEO-01–04 before an implementation decision.

Native text layers can reference on-device font assets without storing binaries in component documents. Local face selection uses the shared authored font renderer across Design, Playground Preview and exports. It has no effect on layer transforms or path geometry. See [local font storage and export](font-catalog.md#local-fonts).

Native text typography stores optional sizing, line-height units, percentage tracking, alignment and CSS-backed Details. Legacy text defaults to the authored fixed frame and preserves its wrapping. Text-specific state Fill and Fill opacity preserve the former default ink for old layers, even if a legacy icon-derived paint exists in the document model.

The text CSS model feeds Design, inline editing, thumbnails, Preview and export. For automatic frames, a hidden browser-native probe uses the actual font stack, shaping, variable axes and wrapping width. The observer reports integer CSS-pixel bounds. Playground projects those bounds onto a read-only view of the selected project, and generated code includes the shared observer and probe style for host-side font changes. Measurement never changes authored coordinates or creates history. Existing auto layers retain their authored center as content reflows. Click-created drafts begin at the pointer and use the measured final box when committed. Fixed-size vertical alignment preserves the authored frame and falls back to top on overflow.

Text Fill is resolved as state paint and recomputed in all renderers. Fill changes take effect at the destination state. Rich-text styling, interpolation of typography properties, text gradients, text stroke and font-specific feature editors remain deferred.

- **Status.** Phase 3 Batches 1–4 support native vector drawing, point editing, authored layer timing, trim, morphing and native paint. Batch 5 uses that architecture for CloudStack. SVG-to-layers decomposition remains in Batch 6.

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

The Pen creates one layer per completed drawing. The model and renderers support multiple contours per layer. SVG decomposition is deferred. Browser coverage starts from a blank board and uses real pointer and keyboard events. [Browser fixtures](../scripts/check-native-path-browser.mjs)

## 4. Per-Layer Timing & Multi-Engine Compatibility Matrix

Batch 4A adds optional TransitionConfig.layerTiming keyed by layer ID on each Smart animate interaction. Existing schema v1 and v2 documents inherit their previous behavior. The rule delay remains a cancelable wait before activation. Each layer inherits the interaction curve and duration. The layer delay is an additional wait after activation. An independent opacity channel inherits the layer defaults and can override them field by field. Group opacity is applied once to the group wrapper.

For each ancestor group, count visible direct children in the stored child order. The group interval times the slot is added to the delay for that child and all its descendants. Reverse order reads slots from the opposite end. The implicit return on hover or press inverts the authored order. A separately authored interaction uses its own timing. The engines retarget the current presentation on a new transition, and reduced motion skips visual delays. Framer Motion and Anime.js use physical springs. CSS samples the spring with the existing CSS curve approximation. The preview and generator use the same timing resolver. Generated code embeds compact forward and reverse timing tables.

| Capability | Design & Preview | Framer Motion Export | Anime.js Export | CSS Export | Honest Handling When Unsupported |
| --- | --- | --- | --- | --- | --- |
| Nested `GroupLayer` transforms | Full SRT composition | Nested `<motion.div>`/`<motion.g>` | Nested `<div ref>` + `animate()` | Nested `<div>` CSS transforms | Fully supported across all 3 engines |
| Layer/group `opacity` & stroke caps/joins/dash | Live preview | `<motion.div opacity>` / `<motion.path>` | `animate(el, { opacity, strokeDashoffset })` | CSS `opacity` + `transition` | Fully supported across all 3 engines |
| Per-layer stagger `delayMs` / `durationMs` | Live preview | Per-element `transition` prop | Per-element `delay` / `duration` | Per-element `transition-delay` / `duration` | Fully supported across all 3 engines |
| Path geometry morphing (`d`) | Live preview | Interpolated `d` when command topology matches; snap otherwise | Topologically matched `animate({ d })`; `setAttribute` fallback | Not natively interpolatable across arbitrary strings | Inspector + Export note states instant snap on mismatched topology or CSS target |
| Native gradient stop color and opacity | Inspector, thumbnail and live preview | CSS transitions on SVG stops | CSS transitions on SVG stops | CSS transitions on SVG stops | Different gradient kinds or stop counts blend between separate paint layers |
| Native gradient endpoints, center and radius | Editable in Design | Motion animates SVG coordinates | Anime.js animates SVG coordinates | Coordinates switch with the active state | Stop offsets switch discretely in all engines |

## 5. Selection Colors, Paint Mode Discipline & State-Specific SVG Styling (Implemented in Batch 1)

### Native stroke trim (Batch 4B)

Keep normalized start, end, offset and direction as optional state-level layer properties in schema v2. Unset properties keep existing full strokes. The Design inspector displays percentages. A zero or inverted span is hidden. Offset is signed and wraps around each contour, so a segment crossing the seam can appear at both ends of an open path. A reversed trim mirrors the segment's position without rewriting the geometry. Each nondegenerate contour gets its own `pathLength="1"` stroke. The compound fill remains one path with its existing fill rule. Imported SVGs keep their existing paint controls.

Trim uses native SVG dash properties and the same layer timing resolver on every export engine. A Framer Motion path that also morphs drives the dash, width and geometry in the same Motion transition. Other trim uses CSS transitions and the existing sampled spring curve. The lettering fixture authors two strokes, a staggered group and separate durations entirely through Playground.

### State geometry and morphing (Batch 4C)

Geometry remains shared until **This state only** is selected in Design. The state copies the shared path and retains subpath and anchor IDs. Undo restores the previous state snapshot, and returning to shared geometry removes the override. Copy and paste remap the same source IDs consistently across matched states. Storage normalizes each override independently.

Matching contours must keep the same viewport, open/closed status, contour order and anchor order. Line segments compile into equivalent straight cubics for morphs. Framer Motion and Anime.js interpolate the matching coordinates and handles. An incompatible topology switches immediately, as does geometry in CSS exports. The Design inspector reports affected states and the CSS fallback.

A browser probe confirmed that CSS interpolates a compatible `d: path(...)` in Chromium and that the tested WebKit build does not support that property. CSS exports use a deterministic geometry switch across both browsers. A geometry crossfade would draw two silhouettes simultaneously and would not maintain one continuous trimmed contour, so the fallback keeps one path. Paint crossfades are independent of geometry changes.

### Native paint integration (Batch 4D)

Native paths can store an optional linear or radial definition inside the existing gradient paint variant in schema v2. The definition contains normalized coordinates and two to sixteen ordered stops. Rendering converts coordinates to the path viewport so even horizontal and vertical strokes have valid gradient coordinates. Imported SVG gradients keep using Selection Colors and the existing preserve and override renderer.

| Transition | Behavior |
| --- | --- |
| Solid to solid | Color and opacity interpolate. |
| Linear to linear or radial to radial with the same stop count | Ordered stop colors and opacities interpolate. Framer Motion and Anime.js animate gradient coordinates. CSS switches coordinates. Stop positions switch in all engines. |
| Solid to gradient, linear to radial, or different stop counts | The outgoing paint fades while the incoming paint appears on the same geometry. |
| Visible paint to or from None | The applicable paint channel fades independently. |

The editor and generated component share the SVG paint renderer. Per-instance IDs scope gradient and geometry references. Fill and stroke reference the same underlying geometry, including normalized trim contours. Paint opacity, stop opacity, path opacity and group opacity each apply once at their respective levels. Generated CSS uses browser transitions without an animation library.

### Batch 4 manual acceptance

1. **Handwriting.** Draw two or more paths with Pen and group them in reading order. Use Stroke end 0% in Default and 100% in the destination. Set a group stagger and an independent duration for one stroke. Reverse one stroke in Design. Hover in Live Preview and in each standalone engine, then leave to verify staggered retraction.
2. **Expressive morph.** Draw a path and create a variant using This state only. Move an anchor or handle without changing its order. Play forward and reverse with Framer Motion and Anime.js. Add an anchor to another variant and check the diagnostic and immediate geometry switch. Repeat on CSS to verify its discrete geometry behavior.
3. **Layered entrance.** Nest groups around paths. Author stagger, group position and opacity changes and a shorter independent layer opacity. Use Reset layer timing to inherited, then reapply an override. Hover, leave before the delayed layer starts and hover again. Compare the settled state and confirm that no interrupted animation finishes late.
4. **Paint and geometry.** Close a native path. Set a linear fill and a radial stroke. In a variant change a stop color, stop opacity, gradient coordinates, a Bézier anchor, stroke thickness and trim. Verify the thumbnail and replay in Live Preview and exported previews. Switch to a different gradient type or stop count in a third state to review the crossfade.

### Batch 5 CloudStack manual acceptance

The previous editable project represented cards and marks as six sibling layers. It approximated the expanded silhouettes and used a single transition. The current schema-v2 project has 20 layers. Two appearance groups each contain three provider groups, with SVG card and mark children. The artwork follows the reference coordinates and stacking, preserves Azure's two linear gradients, and uses the canonical timing table. Fully transparent groups stay available in Layers and let canvas pointer selection reach visible artwork.

The SVG card silhouettes and marks support Selection Colors and transforms. Editing their underlying SVG geometry, including the card outlines and radii, needs the later decomposition work. The reference uses linear gradients on Azure and has no radial gradients. The template keeps the existing interaction model, so overlap between pointer hover and a click latch differs from the reference. CSS samples the configured spring curve.

The [development comparison](cloudstack-comparison.html) shows Chromium captures of both settled states, both fade directions and the result of interrupting an entrance. The focused browser check compares geometry and computed paints in Chromium and WebKit. It checks center, rotation, width and height within 0.6 SVG units or degrees, then exercises all three standalone engines. Regenerate the comparison with `npm run check:cloudstack -- --report` after a production build.

Open Cloud Stack in the Library and preview the reference. Then choose **Inspect & code** and inspect the two artwork groups in Playground. Each contains Azure, AWS and GCP groups with separate card and mark layers. In Preview, hover to expand and move away to collapse. The outgoing artwork fades over 100 ms. The incoming artwork waits 100 ms and fades in over 400 ms. Provider transforms start at 0, 50 and 100 ms for GCP, AWS and Azure respectively.

Compare the settled artwork with the reference, including Azure's gradient, using **Preview in New Tab** for Framer Motion, Anime.js and CSS. In Design, select the expanded Azure icon and edit a gradient stop using Selection Colors. The Playground interaction rules support hover, focus and click. The separate Library reference retains its independent click latch and Escape reset.

- **Figma-inspired Selection Colors ([SelectionColorsSection.tsx](../src/playground/SelectionColorsSection.tsx), [svgPaint.ts](../src/playground/svgPaint.ts)):** When an imported SVG (`sourceKind: 'svg'`) is in `'preserve'` mode, `extractSvgPaintSlots` discovers distinct `fill`, `stroke`, and referenced `<linearGradient>`/`<radialGradient>` `stop` paint slots keyed by deterministic slot IDs (keeping shared multi-path paints grouped and isolating `fill="none"` without hijacking strokes). The Inspector renders per-slot HEX, color spectrum, eyedropper, opacity `%`, `None` toggle (for fills/strokes), per-slot reset, and `Reset all`, propagating edits cleanly across Canvas, Thumbnails, Live Preview, and TSX/JSX exports.
- **Explicit `'preserve'` vs `'override'` separation & `logo.svg` bug fixes ([renderGraphicNodes.ts](../src/playground/renderGraphicNodes.ts), [svgToReact.ts](../src/playground/svgToReact.ts)):** When `'preserve'` is active, inert uniform Fill/Stroke inputs are hidden and `"Change Material Symbol"` is hidden for imported SVGs (`isImportedSvgGraphic`). Switching to `'override'` seeds Fill (`'none'` when absent), Stroke, proportional Thickness, Cap, and Join directly from the imported SVG (never overwriting with `#df5936`/`0` placeholders), fixes `strokeWidth: 0` so strokes hide reliably (`stroke="none" stroke-width="0"`), allows explicit Fill recoloring even when root `fill="none"` is present, eliminates duplicate `fill-opacity`/`stroke-opacity` multiplication, and preserves original multi-color/gradient metadata when toggling back to `'preserve'`.
- **State-specific SVG paint overrides & crossfades ([LiveAnimatedComposition.tsx](../src/playground/LiveAnimatedComposition.tsx), [codegen.ts](../src/playground/codegen.ts)):** States resolve `svgEditMode`, Selection Color overrides, and uniform paint overrides independently. Mixed-mode SVGs (e.g. `CloudStack` Collapsed `#131317` / `#5a5d7b` uniform outline <-> Expanded multi-color/gradient brand artwork) share one deduplicated `<defs>` subtree (`nodeFilter: 'defs-only'`) and smoothly crossfade `preserve` and `override` visual `<g>` layers across **Framer Motion**, **Anime.js**, and **CSS** with authored state transition timing.

## 6. Future Vector Animation Acceptance Benchmarks (Batches 2–6)

1. **Expressive Animated CAC Brand Logo (`logo.svg` -> Batches 2, 4, 6):** Keeping Batch 1's bevel strokes (`strokeWidth: 16`, `strokeLinejoin: 'bevel'`) and clean root `fill="none"`, future vector hierarchy (`"Convert to editable layers"` -> `<g id="logo">` + child `VectorPathLayer`s `A`, `C1`, `C2`, `eye1`, `eye2`) will unlock per-path origin transforms, eye blinking, anticipation/squash-stretch, expressive facial poses, and path morphing (`d`) across states.
2. **Calligraphic Stroke-Reveal Lettering (Apple `hello` / `hola` handwriting benchmark -> Batches 3–4):** Authoring open single/multi-stroke Bézier paths with normalized `pathLength` / `stroke-dasharray` and `stroke-dashoffset` keyframes and custom cubic/spring timing curves across **Framer Motion**, **Anime.js**, and **CSS** exports.

## 7. Security & Isolation Guarantees Retained
- Strict SVG tag/attribute allowlist, `on*` removal, CSS `@import`/`expression()`/`javascript:` sanitization, `<image>` `data:image/*` restriction, zero external network fetches (`check:browser` + `check:exports`), unique `useId()` ID scoping per component instance, CSP opaque-origin isolation in `export-preview.html`, and strict separation from CAC Personalize chrome themes.

## Phase 3.5 — Playground refinement

Correct native stroke visibility and editing before SVG decomposition. Preserve shared rendering, authored opacity, geometry scope, stable IDs and atomic history. Workspace and professional design controls follow in Batches 5.2 and 5.3. Typography, Boolean operations and export compiler optimization remain separate milestones in [the backlog](improvements.md#phase-35--professional-playground-refinement).

### Batch 5.1 stroke and geometry decisions

- Animating the old zero-span guard interpolated `stroke-opacity`. The old dash repeated every contour length, so a second round cap could appear at the far endpoint. The shared [trim resolver](../src/playground/strokeTrim.ts) adds 0.1% to the dash period to keep a repeat beyond the endpoint. A complete contour closes the gap. The zero-span guard uses discrete visibility with the same timing as the dash.
- The editor, thumbnails and all three exports use the same resolver and animate native SVG properties. Authored paint, layer and group opacity keep their existing channels. Wrapped windows allow a 0.1% normalized seam tolerance. Compound paths trim each nondegenerate contour independently. Decorative dash and dot patterns will need their own paint handling inside the trim window.
- Selection click progression uses the hit-tested leaf and current group scope. Each click descends one level within 500 ms and 5 screen pixels. Moving away, dragging, modifiers and tool changes break the progression. Native anchors use the existing point overlay.
- Path continuation appends to the chosen endpoint in local coordinates. Resuming at the first anchor reverses the draft and swaps handles, then restores the authored direction when committing. Stable IDs, frame size, transforms, paint, group membership and timing are retained. Shared geometry edits remain shared. A state-only continuation changes just that override and can make its topology incompatible for morphing. There is no schema migration.
- The authored handwriting fixture samples rendered pixels at both contour ends during partial reveal and retraction. Chromium and WebKit passed the checks in Live Preview and standalone Framer Motion, Anime.js and CSS exports. The fixture also checks that an explicitly authored opacity transition still works.

### Batch 5.1 manual acceptance

1. Draw a connected word with the Pen and use Enter to commit. Choose a 10 px round stroke, set Stroke end to 0% in Default and 100% in a second state, then link them with a 1,000 ms ease-in hover. Watch partial reveal and retraction in Live Preview and each standalone engine. Compare with a state that deliberately changes Stroke opacity.
2. Nest a native path in three groups, rotate or scale the groups and zoom in. Click the same artwork location to select the outer group, descend to each child and enter point editing. Verify Ctrl/Cmd-click deep selection, V tool selection and Escape exit.
3. Select an open endpoint and press P. Add straight and curved segments, finish with P or Enter and verify undo/redo. Repeat from the other endpoint, then cancel with Escape or Backspace. Repeat in **This state only** and check the other state and its topology diagnostics.
4. Start a new path and complete it by switching tool, opening Export or switching states. Reopen the project and verify the path remains editable. Try the same with a single anchor and confirm it leaves no layer.

See [the Chromium and WebKit fixtures](../scripts/check-refinement-browser.mjs).

### Batch 5.2 workspace and stacking decisions

- My Files reads the existing local-storage collection and opens projects by stable ID. Project switches finish valid Pen work, flush edits, validate the saved destination and persist its active identity. Deferred saves verify the captured project and state before writing. A failed write leaves the source project open with Retry local save. Unreadable collections are retained, and invalid entries stay in storage for recovery while remaining unavailable to open.
- The saved state index is restored on open. Viewport, history, group expansion, selection context, preview and temporary geometry editing reset by project. Layer groups keep their expansion while the same project's My Files drawer opens and closes. Workspace state stays outside exported documents. Future Drive sync can track local and remote status independently.
- Display reverses each sibling list without changing canonical back-to-front paint order. A drop resolves against the destination siblings after removing the source. Inside a group means the frontmost child. The existing reparent operation keeps world transforms across states. An intentional reorder changes canonical group stagger slots. Forward playback follows the authored order policy and reverse playback reverses it. Timing overrides remain keyed by layer ID.

### Batch 5.2 manual acceptance

1. **My Files.** Create several files. Check that the drawer starts collapsed, highlights the current file, scrolls inside the sidebar at desktop and 375 px, and closes by heading, Escape, canvas click and inspector interaction. Check reduced motion.
2. **Project switching.** With My Files open, rename or edit A and immediately open B. Return to A, confirm the latest edits and repeat quickly in both directions.
3. **Pen and vectors.** Start a valid open Pen path in A and open B without pressing Enter. Return to A and confirm the path. Repeat with an anchor moved in a state-only override. Verify the saved state and confirm undo, redo and selected points are scoped to the current session.
4. **Save status.** On a blank board check Unsaved. Edit the title and observe Saving then Saved. Focus the icon for its tooltip and verify that it leaves My Files closed. Simulate a browser storage quota failure, attempt a switch and confirm the current document stays open. Restore storage and retry in My Files.
5. **Layer stacking.** Add three overlapping colors and check the top row matches the color on top. Drag up and down, undo and redo, then reload and check the order and top hit target.
6. **Nested hierarchy.** Put artwork in two nested groups and rotate the inner group. Reorder its siblings, drag a layer into it and back to Root, and confirm world-space position and shape. Check progressive canvas selection and forward/reverse stagger after reordering.
7. **CloudStack.** Open a fresh editable Library clone. Check front-to-back Layers, then verify reference stacking, paint transitions, provider stagger and spring behavior in Live Preview and the three standalone export engines.

See [workspace and layer fixtures](../scripts/check-workspace-browser.mjs) and [CloudStack parity checks](../scripts/check-cloudstack-browser.mjs).

### Batch 5.3A gradient editing

- The state-level Fill and Stroke paint definitions are shared across native shapes and paths. Shape layers with a defined native gradient across their states use the existing SVG paint tracks. The centered path viewport and the shape's top-left viewport each map the same normalized gradient coordinates to their own artwork units.
- Stops have optional editor identities in schema v2. Existing stops derive their identities from authored order until edited. The renderer sorts by offset and preserves authored order for equal offsets. New stops sample adjacent colors and opacity using premultiplied interpolation. Paint editing uses the same state overrides as solid paint.
- Canvas handles use the current layer's world transform and viewport zoom, and draft geometry stays in the drawing board until pointer release. Escape cancels the draft. Fill and Stroke target separate definitions. Imported SVG continues to use Selection Colors.
- All export engines retain color and opacity interpolation for compatible stop counts and crossfades for incompatible paints. Stop offsets and CSS gradient geometry switch discretely. Framer Motion and Anime.js tween supported coordinates. Stop IDs are editor metadata and do not enter generated output.

For manual verification, add a rectangle and draw a closed Pen path. Apply a multi-stop linear fill and radial stroke. Drag a stop along the inspector strip, then nest and rotate the layers and edit the gradient handles on canvas at zoom. Repeat in a second state, test undo and Escape, reset to the inherited paint, reload and open all three standalone previews.

The unified inspector composes both native paint channels from the existing color spectrum and one value row. Stop insertion samples the ramp, and stop drag previews in the track until a single history commit on release. Escape cancels a captured drag. The selected stop's opacity and overall gradient opacity remain separate. The Gradient settings disclosure controls precise coordinates and canvas editing. SVG Selection Colors and the schema-v2 renderer are independent of this UI.

### Batch 5.3B decorative strokes

- Optional `strokePattern`, `strokeDashLength`, `strokeGapLength` and `strokeDashOffset` inherit like other state-level layer properties in schema v2. Values are SVG user units, displayed as local px and scaled with the artwork. Dotted ink uses a zero-length dash and effective round caps. The authored cap is retained for Solid and Dashed.
- Untrimmed ink receives its decorative dash directly. Trimmed layers with decoration have per-instance, per-contour alpha masks. The full-length ink retains its dash pattern while the original padded normalized reveal runs on a white path inside the mask. The reveal is slightly wider than the ink to avoid clipping its antialiased edge. In WebKit, referencing an animated reveal path via `use` showed settled ink during intermediate frames. Rendering the animated path directly in the mask resolved that fixture.
- Existing ordinary solid strokes avoid masks. A patterned layer retains its mask across its states so interrupted transitions do not mount a new reveal. CSS interpolates compatible dash/gap/offset values with layer timing. Changes to or from the SVG `none` pattern are discrete. Since masks are spatial, a tightly overlapping section of the same contour can reveal intersecting ink. Separate contours have separate masks. The padded 0.1% trim seam remains.

For manual verification, draw multiple Pen contours and set a contrasting stroke. Toggle the three styles and check that Solid restores its authored cap. Animate a partial reveal to a full stroke, hover out before it finishes, and repeat in reverse with offset. Check the decorative gaps and opacity in Live Preview and in each standalone engine.

### Batch 5.3C alignment and distribution

- Root and parent references are world-axis bounds of their visible artwork captured before the command. The selection reference is the union of topmost selected artwork. The imported SVG viewport is its alignment frame. Native paths use projected cubic extrema and palette shapes use projected outline extrema. Alignment excludes paint effects such as shadows.
- Equal-gap distribution preserves the outer bounds, works with unequal sizes and retains stacking. Overlap is expressed as a signed gap. A single layer that owns both outer edges cannot be distributed. Updates convert the world displacement to each parent-local transform and share one active-state history entry.

For manual verification, place three unlike shapes at uneven positions, select all and distribute in both directions. Verify that the outer bounds stay fixed. Nest and rotate two layers, align a child to its parent and root at a different zoom, then undo and redo.

### Batch 5.3D reflection and quarter-turns

- Schema v2 adds optional state-level `flipX` and `flipY` flags. The transform composes translation, clockwise rotation, uniform scale and independent local reflection. A reflected parent's handedness reverses its child's rotation during composition. Relative transforms recover the correct local translation, rotation and reflection during reparenting, grouping and ungrouping.
- Flip and turn commands use artwork world axes. A single layer or group uses its authored pivot. A selection uses its combined bounds center and transforms the topmost items' positions and orientations together. The commands change transforms without editing geometry, anchor IDs or stroke direction.
- Canvas, thumbnails, Live Preview and generated components use an inner, discrete reflection transform on affected layers. Rotation, position and uniform scale keep the engine's existing transition rules. Reflection changes immediately on state entry in all three engines and never interpolates through zero scale.

For manual verification, group an asymmetric shape, an imported SVG and an open Pen path. Rotate and flip nested groups, then reparent a child and ungroup. Check that the artwork stays in place, and drag a path point in the reflected group. Repeat in a second state, verify reversals and open all three standalone previews. Select two separated layers and check that a quarter-turn carries both around their shared center.

### Batch 5.3R4 precision inspector

Cartesian and Transform fields keep a draft in the shared inspector input until Enter, blur or the end of a keyboard adjustment. A valid draft uses the existing root, layer or multi-selection command for the active state and records one undo entry. The field keeps canvas coordinates and size in pixels, rotation in degrees and scale as a multiplier. It converts displayed opacity percentages back to 0–1 fractions before writing them. Drafts and presentation stay in the editor.

### Batch 5.3R5 drawing board background

`boardBackground` is optional project-level editor metadata. The local reader accepts and normalizes opaque hex colors. Older projects and new projects without this field follow the active palette's high container surface. Color changes and resetting use the existing project history and autosave path. A board-only edit counts as project progress. Project switching uses the existing flush and preserves the project-keyed canvas, Layers and inspector.

The Design board chooses black or white ink by contrast ratio and derives the dot grid, axes and coordinate labels from it. The background applies to the editor surface. State data, artwork, state thumbnails, Live Preview and generated exports use their existing composition model.

### Batch 5.3 manual acceptance

1. **Paint.** At inspector widths from 240 to 375 px, open Solid, Linear and Radial. Confirm a single spectrum and hue row. Insert and drag stops on the track, remove one with its cross and another with focused Delete, and move a canvas handle in a nested layer. Try dark mode and a custom palette.
2. **Library and typography.** At desktop and mobile widths, compare the two 4:3 previews, titles, metadata and actions. Interact with Cloud Stack and Tilt Card, open an editable clone, and check the CAC mark, wordmark and headline wrapping.
3. **Precision.** Select a shape, a path and a group. Verify icons, units and steppers, then type a negative position and decimal scale. Hold an arrow, undo once, redo, and try Escape on a draft. Repeat in a variant and reset to Default.
4. **Drawing board.** Clear the selection, assign a custom color, and compare light and dark grid and axes. Create another project, switch between them, reload, and reset after changing the active palette. Verify that the artwork, state thumbnails and exported components retain their own appearance.
5. **Combined workflow.** Use a trimmed dotted path, gradient handles and a reflected group in one project. Verify interruption in Live Preview and exported Framer Motion, Anime.js and CSS. Repeat with reduced motion and verify that reopening the project restores the intended variant.

### Batch 5.3 closeout compatibility

| Surface | Verified behavior |
| --- | --- |
| Schema v1 | The legacy reader migrates SVG paint, hierarchy defaults and interaction delays. A project without board metadata follows the active theme. |
| Schema v2 | Native paths, gradient stops, decorative strokes, reflection flags and state overrides survive normalization and reload. R5 adds optional project metadata under the existing version. |
| Browser workspace | Autosave, project switches, retry after quota failure, active state restoration, undo and redo, hierarchy, clipboard, and editable Library clones use the existing project boundaries. The board setting also saves when it is the only edit. |
| Framer Motion | Live and isolated standalone preview, strict TSX, JSX SSR and starter ZIP. Compatible gradient coordinates and path geometry interpolate. |
| Anime.js | Live and isolated standalone preview, strict TSX, JSX SSR and starter ZIP. Compatible gradient coordinates and path geometry interpolate. |
| CSS | Live and isolated standalone preview, strict TSX, JSX SSR and starter ZIP. Gradient coordinates and path geometry switch discretely. Compatible paint colors and opacity animate. |
| SVG and preview isolation | Multiple rendered instances keep unique SVG reference IDs. The browser verifies preview CSP, opaque origin and detached opener. |

All three engines keep discrete reflection and topology fallback. The normalized trim seam tolerance is 0.1%. Decorative masks can reveal intersecting ink on tight overlaps within a contour. Alignment bounds exclude paint effects. Browser storage is local to the origin and profile; multi-tab conflict resolution remains open. Horizontal icon scrubbing remains deferred. The main JS chunk still exceeds Vite's warning threshold and bundle optimization remains Batch 9.

### Batch 5.3 production bundle

| Main asset | 5.2 raw | 5.3 raw | Raw change | 5.2 gzip | 5.3 gzip | Gzip change |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| JavaScript | 844,652 B | 872,160 B | +27,508 B (+3.26%) | 263,495 B | 272,884 B | +9,389 B (+3.56%) |
| CSS | 86,983 B | 91,187 B | +4,204 B (+4.83%) | 16,639 B | 17,564 B | +925 B (+5.56%) |

Measurements are from the main `index` assets of the standard production build, using gzip on the emitted bytes. Dependency versions and the lockfile are identical to the Batch 5.2 checkpoint. The package script list adds the design-control gate. The project schema remains version 2 with additive metadata and the existing v1 reader.

### Batch 5.3 regression record

Application assets were fixed after `build:pages` and the standard production build. Tests used isolated contexts with Chromium and WebKit where the suite supports both.

| Gate | Environment | Result |
| --- | --- | --- |
| `build:pages` | TypeScript, Vite | Pass |
| `build` | TypeScript, Vite | Pass |
| `check:library` | Node, WebKit | Pass |
| `check:timing` | Node | Pass |
| `check:shapes` | Node | Pass |
| `check:personalize` | Node | Pass |
| `check:vectors` | Node, Vite starter builds | Pass |
| `check:grouping` | Node | Pass |
| `check:exports` | Node | Pass |
| `check:browser` | WebKit | Pass on the third attempt |
| `check:batch4-browser` | Chromium, WebKit | Pass |
| `check:cloudstack` | Chromium, WebKit | Pass |
| `check:refinement-browser` | Chromium, WebKit | Pass on rerun |
| `check:workspace-browser` | Chromium, WebKit | Pass |
| `check:design-controls-browser` | Chromium, WebKit | Pass, including precision inputs and board backgrounds |

Additional visual checks covered Library cards from 320 to 1280 px with normal and reduced motion, native picker and precision inspector containment at 240, 260, 280, 320 and 375 px, built-in and custom Personalize themes, and the themed drawing board. At 320 px the final build retains the 85 px reduction for shape, path and group controls. The reduced-motion custom-theme board check also forced and recovered from a quota failure on a project with a board-only edit.

The first full WebKit run used an older fixed-background assertion. The fixture now sets an explicit project board color and retains the equality assertion across Personalize changes. The next attempt exposed an ungroup shortcut issued while the numeric input still held focus. The fixture now blurs that field before issuing the canvas command. The first refinement run read zero Pen paths immediately after reload. The rerun waits for the saved project and for the reopened paths, and retains the exact count assertion. The final runs passed with the same application assets. The documented Prototype timing and WebKit post-drag failures did not recur in this closeout.

The R4 screenshot save failure referred to persistent copies of the review images. R6 verified application saving independently in isolated browser contexts, including project switching, reload and quota recovery. Review captures are available in the [screenshot archive](sandbox:C:/workspace/cac53r6/cac-5.3-review-screenshots.zip).

### Batch 6A SVG geometry conversion

The [decomposition analyzer](../src/playground/svgDecomposition.ts) consumes the sanitized `SvgGraphic.nodes` tree from existing import. It preserves source order and group structure and returns each candidate's retained source node, local Y-up center and centered `VectorGeometry`. The geometry uses the same anchors, Bézier handles, framing extrema and path serializer as native Pen artwork. The retained source context carries authored IDs, presentation, transforms and shared references into 6B.

| Input | 6A conversion |
| --- | --- |
| `path` | Absolute and relative M, L, H, V, C, S, Q, T and Z, with implicit repetitions and compound contours. Quadratics become equivalent cubics. |
| `rect`, `circle`, `ellipse` | Unitless SVG geometry. Rounded corners and ellipses use cubic quarter-curve approximations. |
| `line`, `polyline`, `polygon` | Unitless straight segments. Polygon contours close. |
| Arc path commands, unit-bearing dimensions, malformed or degenerate geometry, and other elements | Keep the sanitized source and a preservation reason. This includes definition nodes and references. |

6A verifies geometry under retained SVG presentation. The analyzer is the input to 6B's editor conversion transaction. Layer IDs, placement through the SVG viewport and transforms, inherited paint and CSS, SVG reference scoping, and materializing fallback subtrees belong to that transaction. Effects and source semantics that the native layer model cannot express, including filled open contours, require a fidelity check and a retained SVG fallback in 6B.

#### Batch 6B imported SVG paint contract

Preserve mode keeps original SVG paints, gradients and references. Override mode provides the shared native Solid, Linear and Radial controls as a uniform whole-artwork override. Once decomposed, individual native layers have independently editable gradients. Use the same hierarchy, native paint, state and export architecture for both paths. Document any SVG paint constructs that must stay in a preserved subtree or are unavailable in Override.

Run the [focused browser geometry fixture](../scripts/check-svg-decomposition.mjs) and [vector regression suite](../scripts/check-vectors.mjs) when changing the analyzer. The former compares source and round-tripped vector coverage; the latter verifies all five existing CAC logo paths and their retained stroke metadata.

### Batch 6B.1 SVG conversion in Playground

- Select an imported SVG and open **Convert to editable layers** in the inspector. Review the editable path and preserved SVG counts or the blocker, then confirm with **Convert SVG**. Cancel or Escape returns to the artwork with its project data intact.
- [Materialization](../src/playground/materializeSvg.ts) keeps the original asset ID, parent, name, stacking position and state transform/opacity settings on the replacement group. Authored groups stay nested and source IDs remain as diagnostics. Collision-safe native IDs isolate layers, contours and anchors. SVG viewport mapping, source transforms and reflection compose into the existing CAC coordinates. Representable state dimensions map onto the first level of children, using the source layer's motion timing where specified. Save, reload, undo, redo and project switching use the existing transaction and persistence paths.
- Supported inherited paints, fill rules, stroke caps and joins, and independent node opacity enter the native renderer. Supported original gradients include bounded object-bounding-box linear gradients, circular radial gradients and numeric user-space gradients the native model can express. Complex paint, open-contour fills, unsupported transforms, effects and geometry stay as SVG. A shared reference between siblings preserves their common enclosing subtree. Each fallback retains its required sanitized definitions and supports existing SVG Selection Colors.
- An existing visual paint change across states, a stylesheet that affects the entire SVG, ambiguous source IDs, globally shared visible references, or a viewport that cannot be represented blocks conversion with an explanation. State dimensions that switch the viewport-fitting axis or combine a changing viewport with layer stagger also block. Cohesive SVG fallbacks retain the source viewport for sizing, so their Layers bounds can include transparent space.
- Project schema remains v2 and dependencies are unchanged. Optional metadata records source IDs, retained SVG reasons and imported root presentation. Whole-artwork native gradient Override controls remain scoped to 6B.2.
- The [CAC logo fixture](../scripts/fixtures/logo.svg) uses the source formerly embedded in the vector gate. It yields five independently selectable paths named A, C1, C2, eye1 and eye2 in source stacking order. All retain black 16-unit strokes, explicit `fill="none"`, the authored bevel joins on the letters and default miter joins on the eyes. [Original and converted comparison](sandbox:C:/workspace/cac-6b1/logo-conversion.png)
- Production build, `check:vectors`, `check:grouping` and `check:exports` passed. Both browser engines passed [decomposition](../scripts/check-svg-decomposition.mjs) and [editor integration](../scripts/check-svg-conversion-browser.mjs). The editor fixture checks the five native point overlays and an anchor edit, mixed gradients and scoped fallbacks, nested state transforms, exact undo/redo, cancellation and blockers, clipboard, duplication, reload, switching, isolated standalone preview in Framer Motion, Anime.js and CSS, and inspector containment at 240, 260, 280, 320 and 375 CSS px.

| Fixture and metric | Limit | Chromium | WebKit |
| --- | ---: | ---: | ---: |
| Logo maximum sampled geometry error, base / variant | 0.15 CSS px | 0.01305 / 0.01073 | 0.01305 / 0.01069 |
| Logo normalized RGB difference, base / variant | 6% | 4.950% / 4.569% | 4.894% / 4.915% |
| Mixed native and fallback normalized RGB difference | 6.5% | 5.624% | 5.652% |
| Existing 6A fixture normalized alpha difference | 0.8% | 0.424% | 0% |

The RGB comparison normalizes the absolute pixel delta against the original artwork’s difference from a blank board. It includes edge antialiasing differences after the artwork is rendered in separate SVG layers. The sampled check measures the screen coordinates of each native logo path against its original SVG path independently of rasterization.

### Batch 6B.2 imported SVG overrides

- Uncheck **Preserve original SVG colors** to edit Fill and Stroke in the shared paint picker. Each channel supports None, Solid, Linear and Radial. The picker stores canonical `VectorPaint` in the current state and uses the existing reset and inheritance rules. Changing modes keeps the sanitized source, Selection Colors edits and authored override values.
- The [artwork paint plan](../src/playground/artworkPaint.ts) evaluates normalized gradient coordinates once in the original SVG viewBox. It combines the authored SVG transforms down the tree and supplies a scoped gradient reference with the inverse matrix for each distinct child coordinate frame. The shared stops and animated coordinates are inherited by those references. SVG viewport fitting and the editor’s SRT and reflection then act on the whole result. The canvas handles map the same viewBox through the fitted layer bounds, including meet, slice, alignment and `none` fitting.
- The shared [gradient renderer](../src/playground/NativePaintLayers.tsx) drives the Design canvas, Live Preview, generated TSX/JSX and the SVG layer module. Fill/stroke opacity apply to each eligible painted channel, while authored group opacity, geometry and definitions remain intact. Compatible gradients retain their track by type and stop count. Stop colors and opacities ease, offsets settle immediately, Motion and Anime.js tween coordinates, and CSS applies the new coordinates immediately. Incompatible paint pairs crossfade as ordered artwork branches so each branch keeps its original paint order and group compositing. Preserve and Override use the existing state-mode crossfade.
- Global stylesheets and references to visible SVG nodes can require keeping the source artwork together. Text, images, `<use>` instances, CSS transforms, and singular SVG transforms may retain their authored paint. The inspector indicates when a gradient has limited coverage. Decomposition reports a blocker for whole-artwork gradient overrides because separate native layers cannot yet express all shared gradient frames and transitions. Original supported SVG gradients remain eligible for native conversion. Schema v2 and dependencies are unchanged.
- The actual CAC logo fixture exercises continuous stroke paint, canvas drag history, duplication, clipboard, reload and switching. The nested tile fixture uses a nonzero viewBox, reflection and nonuniform child scale, an original gradient, a mask and group opacity. The [browser fixture](../scripts/check-svg-artwork-paint-browser.mjs) compares RGB samples from the transformed artwork against the equivalent untransformed geometry using the same gradient and compositing. Linear and radial maximum errors were both 0 RGB levels in Chromium and WebKit, against a tolerance of 4 per channel. Standalone checks also compare the reference in all three engines. [Paint mode comparison](sandbox:C:/workspace/cac-6b2/svg-artwork-paint-modes.png) · [240 px inspector](sandbox:C:/workspace/cac-6b2/svg-artwork-paint-inspector-240.png)

### Batch 6C Expressive CAC Logo

- The [native neutral snapshot](../src/library/templates/cacLogoNeutral.json) comes from the [original SVG](../scripts/fixtures/logo.svg) through `materializeSvg` and `ungroupLayers`. Ungrouping removes the import wrapper and preserves placement and source paint order. The resulting `logo` group contains A, C1, C2, eye1 and eye2. Default keeps black 16-unit strokes, explicit None fill, bevel joins on the letters and the original miter joins on the round-capped eyes. The vector check compares the snapshot to a fresh conversion. Regenerate it with `node scripts/check-vectors.mjs --write-neutral-logo` when the canonical import output changes.
- The [project factory](../src/library/templates/expressiveCacLogo.ts) adds restrained demonstration poses because separate expression reference files were unavailable. On Hover, the eyes change length and lean independently while the letters follow with a short group stagger. Press compresses the A and eyes, nudges the letters inward and varies one eye's opacity. Affine path edits preserve contour and anchor IDs and keep both eyes at nonzero scale. Press holds for 220 ms before spring recovery. Pointer entry during the pulse can take it directly back to Hover. Mouse, touch and keyboard activation use the authored Prototype graph.
- The [registry](../src/library/registry.ts) puts the template under Brand and uses the shared 4:3 Playground preview. Inspect & code opens a fresh schema-v2 project. Point editing, paints, states and timing stay in the normal editor. Framer Motion and Anime.js interpolate compatible paths. CSS applies the target path discretely and eases transform and opacity. Reduced motion keeps the state reactions and applies the target geometry without animated interpolation. The navbar mark, dependencies and document schema are unchanged.
- The [focused browser fixture](../scripts/check-expressive-logo-browser.mjs) uses the same geometry and raster comparison as 6B.1. The neutral pose measured 0.01305 CSS px maximum sampled error in both engines against the existing 0.15 px limit. The normalized RGB difference was 4.950% in Chromium and 4.894% in WebKit against the existing 6% limit. Both browsers exercised the five point-edit overlays, a state-specific edit with undo, redo and reload, separate Library copies, reduced motion, mouse, keyboard, touch, rapid interruption, and all three Live Preview and standalone engines. Library layouts passed at 320, 375, 768, 821 and 1280 px. The Library gate verifies that two mounted previews react independently. [Original, poses and Layers panel](sandbox:C:/workspace/cac-6c/expressive-cac-logo-comparison.png) · [375 px Library card](sandbox:C:/workspace/cac-6c/expressive-cac-logo-library-375.png)


### Batch 6D final verification

All 15 established gates and six SVG checks passed on `feature/firstcommit-v1.0` at `206e8e7` plus working-tree changes. The Pages build ran first and the standard production build supplied the fixed assets for the application browser gates. All 13 emitted asset hashes matched before and after verification. The existing Library and SVG analyzer checks also run their dedicated Vite fixtures. Chromium used installed Chrome with Playwright, and WebKit used the matching Playwright build.

| Gate | Environment | Final result |
| --- | --- | --- |
| `build:pages` | TypeScript, Vite | Pass |
| `build` | TypeScript, Vite | Pass |
| `check:library` | Node, WebKit | Pass on rerun |
| `check:timing` | Node | Pass |
| `check:shapes` | Node | Pass |
| `check:personalize` | Node | Pass |
| `check:vectors` | Node, starter builds | Pass |
| `check:grouping` | Node | Pass |
| `check:exports` | Node | Pass |
| `check:browser` | WebKit | Pass |
| `check:batch4-browser` | Chromium, WebKit | Pass |
| `check:cloudstack` | Chromium, WebKit | Pass |
| `check:refinement-browser` | Chromium, WebKit | Pass |
| `check:workspace-browser` | Chromium, WebKit | Pass |
| `check:design-controls-browser` | Chromium, WebKit | Pass |
| [SVG decomposition](../scripts/check-svg-decomposition.mjs) | Chromium, WebKit | Pass |
| [SVG editor conversion](../scripts/check-svg-conversion-browser.mjs) | Chromium, WebKit | Pass |
| [Imported artwork paint](../scripts/check-svg-artwork-paint-browser.mjs) | Chromium, WebKit | Pass |
| [Expressive CAC Logo](../scripts/check-expressive-logo-browser.mjs) | Chromium, WebKit | Pass |
| [Integrated SVG closeout](../scripts/check-svg-closeout-browser.mjs) | Chromium, WebKit | Pass on rerun |
| [Integrated Starter ZIP builds](../scripts/check-svg-closeout-exports.mjs) | Node, Vite | Pass |

The first Library run read the first logo preview's Hover label before WebKit settled the pointer-leave update. The fixture now waits for each mounted preview's expected accessible state and keeps both isolation assertions. The first supplemental SVG run expected one serialization of a fully opaque color. It now asserts the exact computed fill and still checks the stored source and the restored slot. The reruns passed without production code changes or altered fidelity thresholds. The previously recorded broad-suite Prototype and workspace drag failures did not recur. Both builds retained the existing chunk-size warning.

#### SVG conversion compatibility

| Workflow or construct | Verified outcome |
| --- | --- |
| Unitless primitives and supported path commands, including compound paths | Editable native geometry. Placement, proportions, stacking, nested transforms, reflection and paint survive conversion. |
| Representable state changes | The replacement keeps the original asset ID and state settings. Supported size changes carry motion timing to converted descendants. Undo restores the original asset and redo restores the converted hierarchy. |
| Elliptical arc commands, unit-bearing geometry, effects and unsupported semantics | Preserve sanitized SVG subtrees with required definitions. All-unsupported assets receive a diagnostic. Malformed XML is rejected and invalid path geometry is classified for preservation. |
| Stylesheets, ambiguous IDs, globally shared visible references and unsafe state combinations | Block decomposition with diagnostics when the source cannot be split safely. Source content and state data remain intact. |
| Source paints and imported overrides | Preserve restores Selection Colors and saved edits. Solid, Linear and Radial override the artwork. Supported source gradients convert to independently editable native paint. A shared whole-artwork gradient override blocks decomposition when separate native layers cannot preserve it. |
| Workspace and Library | Clipboard, duplication, native point editing, history, reload, project switching and storage failure recovery passed. Both schema versions remain covered. All three Library cards work, and the logo opens independent editable copies. |

#### Export compatibility

| Capability | Framer Motion | Anime.js | CSS |
| --- | --- | --- | --- |
| Live Preview, standalone, TSX, JSX and Starter ZIP builds | Pass | Pass | Pass |
| Compatible native geometry | Interpolates | Interpolates | Switches discretely |
| Compatible transformed gradient coordinates | Interpolates | Interpolates | Switches discretely |
| Paint opacity, state changes and interrupted interactions | Pass | Pass | Pass within CSS capabilities |
| SSR, independent instances and scoped SVG references | Pass | Pass | Pass |

All six integrated starter combinations compiled with native logo morphing beside a transformed imported gradient. Standalone checks exercised the opaque-origin CSP sandbox. Sanitization, malformed input, retained internal definitions and unsupported subtrees are covered by the import, analyzer and browser suites.

#### Fidelity and bundle measurements

| Measurement | Chromium | WebKit | Existing limit |
| --- | ---: | ---: | ---: |
| 6A fixture normalized alpha difference | 0.4241% | 0% | 0.8% |
| 6B.1 neutral / variant maximum sampled geometry error | 0.01305 / 0.01073 CSS px | 0.01305 / 0.01069 CSS px | 0.15 CSS px |
| 6B.1 neutral / variant normalized RGB difference | 4.958% / 4.569% | 4.894% / 4.915% | 6% |
| Mixed native/fallback normalized RGB difference | 5.624% | 5.652% | 6.5% |
| Transformed linear / radial maximum sampled channel error | 0 / 0 | 0 / 0 | 4 RGB levels |
| 6C Library neutral maximum sampled geometry error | 0.01305 CSS px | 0.01305 CSS px | 0.15 CSS px |
| 6C Library neutral normalized RGB difference | 4.950% | 4.894% | 6% |

| Main production asset | Batch 5.3 raw → 6D | Raw change | Batch 5.3 gzip → 6D | Gzip change |
| --- | ---: | ---: | ---: | ---: |
| JavaScript | 872,160 → 915,117 B | +42,957 B (+4.93%) | 272,884 → 286,728 B | +13,844 B (+5.07%) |
| CSS | 91,187 → 91,598 B | +411 B (+0.45%) | 17,564 → 17,687 B | +123 B (+0.70%) |

Measurements use the main emitted `index` assets and Node gzip. Dependencies and lockfile are unchanged. Documents remain schema v2 with optional additive metadata and the existing v1 reader.

#### Visual review and manual acceptance

Actual inspector widths of 240, 260, 280, 320 and 375 CSS px passed. Light, dark and custom conversion and paint captures were reviewed, along with the logo comparison and responsive Library card. [Verification logs and screenshots](sandbox:C:/workspace/cac-6d/cac-6d-evidence.zip)

Rounded corners and ellipses retain cubic approximations. Preserved subtrees can include transparent viewport space in the layer bounds. Complex unsupported SVG geometry, effects and references stay imported when native parity is uncertain. CSS retains discrete geometry and gradient-coordinate switches. The demonstration poses were authored without separate expression reference files.

- [ ] Import mixed SVG artwork. Convert, inspect native and preserved layers, then undo, redo and reload. Confirm that a blocked conversion leaves the source intact.
- [ ] Change Selection Colors, try Solid, Linear and Radial, then return to Preserve. Edit sibling native gradients independently after converting supported source paints.
- [ ] Try all three Library cards and open two Expressive CAC Logo copies. Edit one copy and confirm that the other retains its original paths and states.
- [ ] Review logo interactions and standalone exports across all three engines, including CSS switching behavior.
- [ ] Confirm the [pending UI queue](improvements.md#approved-post-53-ui-refinements) and proposed order after manual acceptance.
