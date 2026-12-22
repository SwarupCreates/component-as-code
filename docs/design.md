# Design guidelines

## GEO-01 - Corner controls

Keep radius, editable value, flexible slider, individual corners and smoothing in one row. A uniform edit clears per-corner differences. Use spatial fields for boxes and named inner/outer fields for stars. Popovers overlay the inspector, constrain scrolling to long content and support Escape. The canvas locator is transient and never part of the art. Smoothing uses 0-100% and a pointer snap near 60%. The iOS marker is a CAC visual reference, not an Apple specification. Numeric entry bypasses snapping.

## Stroke alignment

Use the shared compact, icon-only Inner / Center / Outer segmented control above line_weight. The dashed reference square stays fixed as its pen moves. Span the row so the control fits at 240 px. Keep keyboard navigation, pressed state, tooltips and reduced motion. Mixed values show no selected segment. Hide for open contours and unsupported artwork.

## Selection, creation and Effects

Keep creation defaults separate from legacy rendering and migration. Use solid #EEEEEE fill, black stroke, full opacity and no effects for new closed native shapes and Pen paths. Preserve tool-specific stroke widths. Draw one board-contrast selection frame in screen pixels outside the artwork filter tree. Never use a secondary selection shadow. Use a floating, icon-centered Effects picker. Opening the picker alone must leave collapsed sections and the layout unchanged.

Keep handles interactive and leave the frame pointer-transparent. Multi-selection uses one combined frame. Preserve entered-group, point, snapping and keyboard guides. Use the same anchored Material listbox and effect registry for adding and switching effects. Only an actual addition opens the section and the new accordion.

## Property symbols · UI-ICON-01

Use the local Material Symbols Outlined subset and the shared registry. Stroke thickness uses `line_weight`. Spatial X positions and offsets use `arrow_range`, Y uses `height`. Apply the same mapping to shadow offsets, gradients and state overrides. Keep alignment, width, height dimensions, scale and distribution controls distinct. Center each symbol on the numeric field and verify the offline subset after registry changes.

Web Settings separates the active build and channel from Latest Stable. Keep the compact web switch distinct from desktop OTA preferences. The Library download targets the current web version and falls back to official Releases.

## Inspector density and contextual guidance

Prioritize compact, intuitive, icon-driven controls over explanatory copy. Keep paragraphs and instruction blocks out of routine inspector surfaces. Use semantic icons, accessible names, concise tooltips and contextual validation. Make compatibility limits discoverable through contextual details or compact warnings with expandable details. Put technical explanations in documentation. Preserve meaningful errors, security warnings, destructive confirmations and essential accessibility information.

Keep each effect in its own rounded disclosure. Use a grip, contextual type icon, name, visibility and removal in the header. Keep controls inside the row and let the parent inspector own scrolling.

## Inspector flow and disclosure motion

Keep one primary vertical scroll owner per inspector. The bounded workspace grid and column flex containers need min-height zero. The flexible .inspector-body owns overflow-y auto and position relative. Its children keep their intrinsic height. Absolute screen-reader labels must resolve inside this scrollport. Preserve their accessible text. Do not mask document overflow or give inline properties their own scrolling regions.

Use [InspectorSection, InspectorReveal, InspectorItem and InspectorDetails](../src/components/InspectorSection.tsx) for inline property groups, contextual controls, keyed insertions/removals and native disclosures. Animate the actual grid track between zero and one fractional unit, with the CAC layout spring, fading content and rotating chevrons. Place spacing inside the animated area. Clip only during movement, make exiting controls inert and keep expanded focus rings visible. Keep actions separate from keyboard-operable heading buttons. Honor reduced motion without remounting the editor. Avoid maximum-height guesses, translated siblings and forced scroll resets.

Genuine menus, font browsers and settings popovers stay anchored outside the content flow. Keep their independent viewport constraints, scrolling, entrance/exit motion, Escape behavior and focus restoration. Verify document height, scroll ownership, keyboard focus, interruption and panel bounds at all six inspector widths.

## Layer effects

Artwork starts without elevation. Apply shadows only from the compact Effects section below Fill and Stroke. Selection outlines, the drawing board, interface elevation, library cards and filters imported with SVG retain their separate roles. The former 0 7px 14px brown shadow came from .shape-surface and .shape-vector-surface in editor.css and the box/vector styles emitted in codegen.ts. It was never stored as a user choice.

Use the plus button to append a drop shadow. Keep the effect icon, type selector, visibility and removal on one compact line. Wrap long type names within the selector. Put duplicate and ordering actions inside the disclosure. Animate shadow-only fields and capability warnings in flow when type changes. See [effects](effects.md). Each row expands, hides independently and can be removed. Offsets use the shared precision controls, positive X right and positive Y down in local coordinates. Blur, spread and opacity use the icon, editable value and flexible slider pattern. Use the shared spectrum, HEX, Copy and eyedropper controls. New shadows start at X 0, Y 4, blur 8, spread 0 and black at 20%. Use Undo/Redo for recovery.

Multi-selection aligns rows by stack position. Mixed fields retain their distinct values until edited. Partial rows edit only the layers with that slot. Adding creates an independent shadow on each selected item in one history change. Select the group itself for a single composite shadow. See [rendering and overrides](vector-architecture.md#layer-and-group-effects).

## Theme and Settings

Use the existing Personalize launcher with keyboard-accessible Theme and Settings tabs. Begin Settings with platform, channel and version facts. Include canary only when published. Web is informational. On native Windows, a verified newer offer drives both small count-free dots and the compact banner above the hero. Dismissal affects only the banner. Keep the desktop installation symbol inside the action, with dismiss alongside it. Use measured bytes and the shared wavy linear indicator, indeterminate without a total. Keep reduced motion static. Never imply installation success before reading the actual version on relaunch.

## Prototype layout

Use a compact Design variant selector and a distinct [Prototype workspace](interactions.md) with static artwork, draggable handles, arrow paths and interaction pills. Double-click or tap Edit in Design to edit artwork. Keep the bottom strip retired. Graph coordinates are independent of artwork. Keep playback start visually distinct from editing selection.

### Prototype connector geometry

Use an open, round-ended chevron on the final tangent of every link and drag preview. Scale its stroke with the themed line, including hover and selection. Keep the wider transparent hit path. Prototype is a creative design workspace. Prioritize visual fluidity and predictable direct manipulation over mathematically optimal routing. Use natural Bézier curves with open arrowheads and stable curve-relative pills. Keep the same geometry throughout a gesture and on release. Prefer simple lane offsets and accept occasional crossings and overlaps. Keep camera motion independent of routing and preserve user placement.

## Semantic interaction icons

Use a function-specific Material Symbol with a concise label and an accessible description. Use the [shared metadata](../src/playground/interactionMetadata.ts) across connector pills, menus, summaries and the inspector. The pill identifies the trigger. Show the action in its own control. Keep suggested triggers inactive until the user applies or chooses one. Check the complete symbol subset after registry updates.

## Interface density

Use a natural, visually driven hierarchy with purposeful whitespace. Remove counters, badges and explanatory labels that duplicate what the interface already communicates. Prefer contextual controls and familiar Material Symbols with accessible names and tooltips. Use text for unfamiliar actions, warnings, status and accessibility. Keep nested containers to a minimum and preserve a clear keyboard focus indicator in light, dark and custom themes.

Library search sits beside the category controls above the cards. Cards show category and version as plain metadata. Export places the generated filename and language control in one header, with read-only syntax, line numbers and local search. Playground Preview remains the interactive playback surface.

Export uses a React mark by the filename and places the temporary engine target opposite code search. The project engine is the default. Show generation feedback before replacing source, keep match arrows inline, and keep export actions disabled until the selected output is ready.

Use [the Material 3 web guidance](../skills/material-3/SKILL.md) when designing or reviewing the interface. The project copy includes six design references and the upstream license. Two Claude-specific command metadata fields were removed for Codex compatibility. [Upstream revision](https://github.com/hamen/material-3-skill/tree/14385f2bf3804d8779f8b4db2604211f1e70b4c1/skills/material-3)

## Typography

Compound controls own a single keyboard focus indicator. Pointer focus uses a semantic border or tonal change without shifting content. Keep the visible focus indicator clear in light, dark and custom themes, and leave canvas text editing and selection ink board-derived.

Use the native canvas selection for the planned rich-text inspector. An expanded selection scopes compatible inline typography and Fill properties. Paragraph controls continue to address the layer. Keep the selection visible through inspector interactions and give mixed values and inherited properties distinct states in the existing controls.

Keep variable axes contextual to Type settings and the variant menu. Use validated axis ranges, names and defaults, one precision input and shared Material slider, and show named instances only when the supplied coordinates are complete. Static families retain their actual named variants. Use Custom when edited coordinates leave a verified variant or instance.

Expose axis controls only after the authored face is loaded and the axis is confirmed. A fallback may show a smaller set and must identify its limits. Keep popover focus outlines on the actual controls, with no outer ring on the programmatically focused surface.

Place axes marked hidden in the loaded font under Parametric axes. Use the binary’s named coordinates in the variant menu and keep Width edits independent of the artwork transform.

Use Google Sans Flex for the application UI, including editor labels, menus, buttons, tooltips, and numeric inputs. Map Material 3 type roles to this family. In the editor, use a title role for the component name, label roles for actions, and body roles for property values.

```css
@import url('https://fonts.googleapis.com/css2?family=Google+Sans+Flex:opsz,wght@1..144,1..1000&display=swap');

:root {
  font-family: "Google Sans Flex", sans-serif;
  font-optical-sizing: auto;
  font-style: normal;
}
```

Set weight per type role. Form controls inherit the application typography.

## Button icons

Use the shared [Icon component](../src/components/Icon.tsx) and [typed registry](../src/components/iconRegistry.ts) for official Google Material Symbols Outlined. Deliver the exact subset locally for offline and GitHub Pages use. Update the subset and ligature checks when adding a symbol. Preserve original paths and viewBoxes when an SVG is required, with provenance in [Third-Party Notices](../THIRD_PARTY_NOTICES.md). Use the authentic family specimens in the Material Symbols picker.

- Start every enabled button icon at `"FILL" 0`. Hovering anywhere on the button animates its icon to `"FILL" 1`. Leaving returns it smoothly to outline. Keep weight, optical size, and the icon's box stable in both directions.
- Apply the same fill on keyboard focus and keep a visible focus ring. On touch, use the pressed state for feedback. Disabled controls keep their resting appearance.
- Use the Material short motion token for the transition on `font-variation-settings`. With reduced motion enabled, show the target state immediately. Give icon-only buttons an accessible name and tooltip. Use consistent 400 weight and neutral grade, with the optical size matched to the glyph and clamped to the supported 20–48 range. Keep the larger 24 px toolbar controls and use 16 px for compact controls where space permits.
- Keep Material Symbols as the primary application UI icon system (using `stylus_fountain_pen` for the top-right Design mode toggle, `colorize` for global eyedropper sampling via [EyedropperButton](../src/components/EyedropperButton.tsx), and `palette` for CAC Personalize); render technology brand marks exclusively through [TechStackLogo](../src/components/TechStackLogo.tsx) (selectively extracted at build time from `tech-stack-icons`, plus the user-supplied theme-aware Anime.js circular SVG that swaps `#000000`/`#FFFFFF` between dark and light themes while keeping `#EB5049`) for supported export formats and animation engines only.

## Shared editor controls

The New component dialog lets the user select the project engine before creating a blank board. My Files provides Change animation engine with an explicit confirmation and project-specific compatibility notes. Preview and Export may display the engine as read-only context. Keep the shared Design and routine Prototype controls focused on authoring.

Use the shared numeric, color, dropdown and selection-control primitives with consistent dimensions and semantic tokens. Review actual inspector widths of 240, 260, 280, 300, 320 and 375 px in light, dark and custom themes. Verify mouse, keyboard, touch and hybrid input, plus spring and reduced-motion behavior. Use official Material Symbols where they fit the action and accurate SVG specimens when the control represents stroke geometry.

The [approved UI refinements](improvements.md#approved-post-53-ui-refinements) document the shared controls. The compact gradient editor follows Material Design contrast and interaction principles for the track, markers and row actions.

Check browser viewports separately at those same widths. Let navigation text, Library filters and workspace
actions reflow when space runs out. Keep dialog and popover controls within the viewport.

Playground fits the dynamic viewport. Its workbar reserves its actual space, while the inspector and
Layers/My Files scroll internally. The Library and other website pages retain normal document scrolling.
Use two precision columns when both fields fit their numbers, units and steppers. Base fallback
decisions on available inspector width. Show stroke caps and joins where the geometry can render their effect.

Omit the geometry scope selector. Base edits update shared path geometry unless an explicit override already exists.
Secondary edits create or update only the active variant's path override. Preserve existing point IDs, topology
diagnostics and overrides. Opening a document or switching variants never rewrites paths.

Use the [Material 3 Expressive slider](https://m3.material.io/components/sliders/specs) for standard scalar ranges.
Give the vertical handle breathing room between the tracks, round their outer corners, and mark their endpoints.
For bounded Design scalars, use one row with a descriptive Material icon, a plain editable value with its unit
and a flexible track extending to the right content edge. The icon also provides the numeric scrub target. Show focus without shifting the layout and show a value
above the handle during a drag. Keep the numeric field borderless at rest and omit steppers on these rows.
Use a 16 px icon column and a 4 px gap before the left-aligned number. Anchor the expanded editor to its value cell. Give the track all remaining space.
Keep 6–8 CSS px between the value column and the start of the track. Give common values and their adjacent units
52 CSS px at the default text size. Use tabular numerals. On focus, longer values can expand into an overlay without
moving the track. Keep their full text available in the tooltip and to assistive technology. Hover, focus, editing and
dragging keep the same track endpoints. Position the floating drag value outside normal layout and map pointer input
to the rendered track.
Arrows step normally, Shift and Page keys take larger steps, Alt takes fine steps, and Home and End reach the limits.
A pointer gesture previews artwork continuously, commits once on release and can be canceled. Keep vertical scrolling
available on touch. The hue and saturation controls and multi-stop track retain their color information and interaction.

Corner radius slides from zero to half the shorter shape dimension. The precision field keeps the existing maximum
of 40 px or the rounded half-dimension, whichever is larger. Layer opacity and stroke trim start and end slide from
0–100%. Trim offset slides from −100% to 100% and uses the existing cyclic rendering. Stroke thickness slides to
24 px with the existing 0 px minimum, or 1 px on open native shapes. Its precision field accepts larger valid values.
Stroke trim uses the inspector section heading and a Forward/Reverse segment with named directional icons.

Drawing board appearance is project-specific and independent of theme and authored artwork. The default is
`#EEEDE7`. Derive editor overlays, cursor tones and transparent text-editing boundaries from the board. Preserve
actual text paint, and omit editor-only controls from Preview, thumbnails and exports. Use the official Material
Symbols Outlined `title` for the Text tool and native text layer. Native text animation is edited in Prototype.

Position groups the alignment reference, horizontal and vertical alignment, contextual distribution, Cartesian
coordinates, orientation and Center. Dimensions and appearance contain size, scale, opacity and applicable geometry.
Numeric units follow the intrinsic value, leaving any extra space before the steppers. Gradient stop rows reserve
space for both 100% values and give the integrated HEX and Copy field the remaining width. Keep Remove beside opacity
at the right edge. Below 15 rem of paint container width, move opacity and Remove together to a second line.
Highlight the entire selected row in both layouts.

Prefer content-sized controls. Give icon-only segments equal targets and place titled property selectors at the right edge. Use full-width selectors when the layout calls for them.

Use Undo/Redo for individual edit recovery. Keep state overrides and restoration paths. Clear a supported field and
press Enter to restore its inherited or default value. Omit permanent per-property Reset actions and decorative Edited
badges. Preserve project recovery actions. Give every permanent control a clear purpose. Cartesian Center (0, 0) uses
a Material Symbol button with a tooltip and keyboard access. Give editable HEX fields a shared outline and integrated Copy
before the eyedropper. Announce clipboard feedback through the same action.

Keep one saturation and brightness spectrum and hue slider across paint modes and stop selections. Place them
above the gradient track and compact stop rows. The marker and row swatch select the stop. Each row keeps position,
HEX, opacity and removal directly accessible. Keep whole-paint opacity in the paint summary. Open gradient
coordinates and canvas editing options from the contextual settings icon. Measure 8–12 CSS px of clearance between
the hue handle and gradient track where practical.

## Applying Material 3 to the editor

Use Motion for React for application layout changes. The existing CSS determines each layout's final size and position. Use the shared [layout spring](../src/motion.ts) for expanding navigation and, when needed, panels, shared elements, and repositioning, and use a dedicated restrained `selectionSpring` on one persistent, absolutely positioned indicator per group (measure active button bounds, animate horizontal position and width only, snap on wrap or reduced motion) ([AnimatedSegmentedControl](../src/components/AnimatedSegmentedControl.tsx)) for single-row mutually exclusive pill selectors so the active background glides continuously across variable-width options (`Design/Preview`, `Design/Prototype`, Export view & `TSX/JSX`, Symbol family, Library Hero pose / `Component origin`, Personalize `Light/Dark/System`, and single-row desktop navigation) using semantic MD3 surface/container tokens (falling back safely on wrapping multi-row category chips or reduced motion). On mobile (`<= 820px`), the navigation drawer renders capsule pills (`9999px` radius) inside one seamless sticky translucent `.topbar` (`var(--topbar-bg)` + `backdrop-filter: blur(12px)`) animating natural content height smoothly on toggle and reversal without seams. Replace horizontal cramped engine pills with a reusable accessible [AnimationEngineSelector](../src/components/AnimationEngineSelector.tsx) dropdown paired with `28–30px` logos and centralized [engine registry](../src/playground/engines.ts) metadata. Bottom state cards preserve compact matched `Add state` dimensions and `title` + ellipsis truncation without dock rename clutter, while Prototype Inspector `State Settings` (`PrototypePanel.tsx`) provides minimal click-to-edit inline renaming (`Base · <name>` + Enter/blur commit, Escape cancel, validation) matching the topbar file-name UX. Keep the brand and controls at their natural proportions during a layout transition. Respect the system reduced-motion setting. Leave Material Symbol fill transitions in CSS. Add modal, stagger, and gesture presets when there is an actual interaction to review.

Authored component motion and interactive state transitions support [interactive curve and spring math](../src/playground/motionMath.ts), [live physics rendering](../src/playground/LiveAnimatedComposition.tsx), and [state-machine runtime controls](../src/playground/useStateMachine.ts), allowing **Framer Motion**, **Anime.js**, or **CSS** parity between the Playground and standalone exports. Each prototype interaction owns one `Delay` (`after-delay` waits on trigger delay; all transition actions use `transition.delayMs` with independent forward/reverse rules and pre-commit cancellation on interruption), organized logically around Trigger, Action, Destination, Animation Engine, Animation, Easing/Spring, Duration, and Delay. Shape authoring flows from a single centered **Add shape** toolbar trigger into [ShapeModal](../src/playground/ShapeModal.tsx) (matching [IconsModal](../src/playground/IconsModal.tsx) modal tokens and layout), backed by the typed registry in [shapes.ts](../src/playground/shapes.ts). The [Component Library](../src/Library.tsx) pairs live interactive cards with a dual-origin provider ([registry.ts](../src/library/registry.ts) supporting both handcrafted React modules (`Cloud Stack`) and Playground projects (`Tilt Card`)), lazy preview rendering inside isolated error/motion/theme boundaries ([LibraryPreview.tsx](../src/library/LibraryPreview.tsx)), shared 4:3 preview frames and aligned card footers, and direct Playground handoff via `#playground` routing ([main.tsx](../src/main.tsx), [storage.ts](../src/playground/storage.ts), and [cloudStackTemplate.ts](../src/library/templates/cloudStackTemplate.ts)) instead of duplicating inspection/export modals inside Library. Box primitives preserve classic CSS border/radius composition while non-rectangular polygons, lines, arcs, arrows, rings, and crosses render canonical pixel-space SVG paths across canvas, thumbnails, live engine renderers, and exports, exposing only shape-relevant controls and reusing [ColorSpectrumPicker](../src/components/ColorSpectrumPicker.tsx) and [EyedropperButton](../src/components/EyedropperButton.tsx) (with `EyeDropper` feature detection + safe page/canvas sampling fallback) across Shape/SVG Fill & Stroke and Personalize seed slots.

Use semantic Material 3 roles for color, type, shape, elevation, and motion so built-in seasonal palettes, custom dynamic seed themes, and light/dark appearances replace application chrome tokens cleanly via [PersonalizeLauncher](../src/components/PersonalizeLauncher.tsx): on desktop via the floating bottom-left `palette` FAB and popover, and on mobile (`<= 820px`) via the mobile navigation Personalize capsule opening a full-width translucent frosted-glass bottom sheet (`top grab handle`, safe-area padding, close/scrim/Escape dismissal). Pre-generated built-in palettes (`Autumn`, `Winter`, `Spring`, `Summer`, `Blossom`, `Midnight`), deterministic Northern Hemisphere seasonal scheduling (`Auto`), and a zero-FOUC pre-init script resolve in pure TypeScript (`cac.personalize.v1`), while `@material/material-color-utilities` lazy-loads only when opening the custom seed creator with its interactive [ColorSpectrumPicker](../src/components/ColorSpectrumPicker.tsx). Keep component-owned shape/SVG/icon colors, saved projects, exported code, and the neutral `#eeede7` artboard paper strictly independent of the application theme.

## Visual acceptance fixture (Tilt Card scenario)

The Playground opens to an empty drawing board (`Default` state, zero layers) for blank-canvas authoring. Imported SVGs (`sourceKind: 'svg'`) display their own `"Imported SVG · <name>"` header (hiding Material Symbol browser actions) and surface `SVG Paint Mode` (`Preserve original SVG colors` per state): `'preserve'` exposes Figma-style **Selection Colors** per detected fill/stroke/gradient stop (while hiding inactive uniform Fill/Stroke inputs), whereas `'override'` unlocks seeded uniform Fill, Stroke, None toggles, Thickness, Cap, and Join alongside Layer Opacity with non-destructive mode switching and animated crossfades in Preview and Exports. For visual review and multi-state export regression checks (`createTiltCardFixture`), compose a desktop frame with the **Hover** state active: use the left panel for a component root with **Card** and **Icon** children, the center for the tilted card, and the right panel for its properties, with **Default**, **Hover**, and **Selected** thumbnails below the canvas.

The first review should answer three questions.

- Can a designer find where to rotate the whole component and where to recolor just the card?
- Can they identify which properties were changed in Hover, including without relying on color alone?
- Does the canvas artwork stay legible beside the editor controls in the proposed theme?

Palette, panel proportions, and final theme variants are open for Swarup's review.

## Phase 3 Batch 2 Editor Surface Decisions
- **Floating Bottom Editor Toolbar (`EditorToolbar`):** Positioned inside `.canvas-stage-shell` immediately above `.state-dock` with MD3 frosted container tokens (`--md-sys-color-surface-container-high` / translucent surface, `--md-sys-color-outline-variant` border) and centralized Framer Motion `selectionSpring` active-tool indicator (`Select V`, `Hand H`, expandable `Shape tools` flyout with `R`/`O`/`L` quick tools + `All 27 shapes…`, `Icons`, `SVG`, contextual `Group`/`Ungroup`, and `Undo`/`Redo`). `.workbar-center` remains clear; the Design-only `Pen` (`P`) is enabled in `EDITOR_TOOL_REGISTRY`. Never rendered in Preview mode or exports.
- **Viewport Zoom & Pan (`0.1–8x`):** Independent `{ zoom, panX, panY }` stage transform with pointer-centered `Ctrl+Scroll`, temporary `Space+Drag` or `Hand` pan, bottom-right HUD (`-`, `%` reset to `100%`, `+`, `Fit artwork` `Shift+1`, `Zoom to selection` `Shift+2`), and strict isolation from authored transforms and exported components.
- **Tool legibility and cursors.** Use 24 px glyphs for Select, Pan, Pen, Group and Ungroup, and 20 px for other main toolbar actions. Toolbar icons rest outlined and change fill with hover, keyboard focus, and press. Design artboard cursors stay filled while active. Use official `FILL=1` geometry where available, with a solid dark fill and thin light edge at 24 px. Select’s hotspot is `6 2`. The official open hand and the CAC closed hand share `12 13` for Pan. Resize handles keep directional cursors in Select and Shape uses a crosshair. The Pen cursor and its insert, delete and close badges share the nib hotspot at `5 19`. Preview and generated code use their own cursor behavior. [Before/after icon inventory](iconography-review.html)
- **Vector editing overlays.** Use semantic foreground and surface colors for path outlines, fixed-size anchor targets and Bézier handles. The dashed live segment and emphasized starting anchor indicate the next segment and closure. Point controls live in the existing Design inspector. Thumbnails, previews and exports render authored artwork alone.
- **Layer timing in Prototype.** Within an expanded Smart animate interaction, show Layer timing when one layer or group is selected. Use the existing number fields and curve controls. Empty fields inherit timing and show the inherited value as a placeholder. Layer opacity has its own fieldset, and child staggering appears only for groups.
- **Native stroke trim.** The Design inspector shows start, end and signed offset as percentages and a forward/reverse selector when a native path is selected. The drawing board and state thumbnails display the selected state's stroke window independently of fill.
- **Decorative stroke.** Native shapes and paths offer Solid, Dashed and Dotted when a stroke is present. Dashed exposes dash and gap length. Dotted exposes gap length and shows its effective Round cap. Dash offset is available for both patterns. These local pixel fields are independent of the percentage-based reveal controls.
- **Progressive selection.** Under Select (V), rapid clicks on the same artwork descend one group at a time. Click again on the selected native vector to edit its points. Ctrl/Cmd-click selects the hit layer directly, and Escape exits point editing.
- **Pen completion and continuation.** Enter commits the open path. P again, V, other toolbar tools and editor controls such as Export commit a valid draft before acting. Click the starting anchor to close. Escape or Backspace discards unfinished work. A single-anchor draft is discarded on completion. In point editing, the larger open endpoints indicate where drawing can resume. Select one and press P to extend that contour in its current geometry scope.
- **My Files.** The folder disclosure above Layers starts collapsed. Its scrollable list highlights the open project and offers open, new, duplicate and delete. Rename through the title in the workbar. Clicking the canvas or inspector closes the list while preserving the intended interaction. Escape closes it when an active editor input, Pen draft or menu has priority. The drawer and active-row highlight use shared springs and respect reduced motion.
- **Filename and local save status.** Click or keyboard-activate the filename to edit inline. Enter and blur commit, and Escape cancels. The title truncates at narrow widths and keeps its full accessible name. Non-interactive Unsaved, Saving, Saved and Save failed pills sit beside it, with a polite live announcement. Saved appears for 1.6 seconds after a successful write and collapses with the shared spring. Reduced motion removes the collapse animation and spinner rotation. My Files offers Retry local save after a failure and keeps the current project open if saving prevents a switch.
- **Layer stack.** The top item is frontmost at every group depth. Drop above to bring artwork forward, below to send it backward and on a group's center to nest at its front. The Root row drops to the front of the root stack.
- **Alignment.** Design shows six alignment actions for visible layer selections. Multi-selection defaults to its combined bounds. A common parent group and the root artwork are available references where applicable. Three or more eligible layers expose equal-gap distribution.
- **Orientation.** The same Design section offers horizontal and vertical flips and clockwise and counterclockwise quarter-turns. Single layers use their pivot. Multiple layers rotate and flip together around their combined bounds center. State-specific flips switch immediately, while ordinary motion keeps its authored timing.
- **Precision inspector.** [NumberInput](../src/components/PrecisionInput.tsx) serves Design geometry, stroke and paint, Selection Colors, Prototype timing, spring values and individual Bézier coordinates. Drag the leading property icon horizontally to preview a change. Shift adjusts coarsely and Alt finely. Release commits one undo step. Escape, pointer cancellation, lost capture and window blur discard the preview. Mixed and inherited values retain their blank field treatment.
- **Compact precision.** Gradient stop and paint percentages use the percent unit as the drag handle and retain typing and arrow keys in the compact row. The Selection Colors opacity slider, curve graphs, Bézier tuple paste and canvas zoom buttons remain available. Cartesian Center uses the existing Material center glyph and accessible name.
- **Drawing board background.** Clear artwork selection in Design to expose the shared color controls. Design and Playground Preview use the project's saved color or warm paper `#EEEDE7`, independent of application appearance or palette. Reset to default background clears the override. Design grid, axes and coordinates adapt to the resolved color. Artwork, thumbnails, Library cards and standalone exports keep their own rendering.
- **Native typography.** Font family, variant, size, line height and tracking remain in the primary inspector. Horizontal alignment uses Google's Outlined Format Align artwork. Vertical alignment appears for Fixed size. Type settings adds an optional Details tab for kerning, standard ligatures, underline, strikethrough and text case. These controls change presentation while retaining the original document text. Text animation stays in Prototype.
- **Text frame placement.** Click with the Text tool for Auto width or drag for Fixed size. The active parent's local coordinates determine placement. Auto height wraps to an authored width and derives height. Existing documents default to fixed dimensions and retain their wrap preference. For either automatic mode, a corner drag changes width along the local horizontal axis, keeps the opposite horizontal edge anchored and recomputes height around the center. An Auto width drag changes the mode to Auto height. Fixed-size corner drags keep the opposite corner anchored. Alt resizes about the center. Frame resizing leaves font size and geometric scale unchanged. Fixed frames clip overflow, aligning overflowing content to the top.
- **Text Fill.** The solid Fill group uses the shared spectrum, HEX copy and precision control. Fill color and Fill opacity can each inherit or override the Default state. Layer opacity is independent. Text stroke, gradients and effects are deferred.
- **Library previews.** Cards remain 4:3. A separate wrapper scales the artwork to 72% of the contain-fit area for square and landscape art and 80% for portrait art. Scale is stable across interactions. Cloud Stack fits its combined visible endpoint envelope, Tilt Card fits all authored states, and Lantern fits its body and cord with an unscaled strip for the status and sound controls.
- **Path geometry scope.** Native paths default to shared geometry. The Design inspector offers This state only and identifies states whose geometry will switch immediately. CSS export displays its geometry limitation at engine selection.
- **Paint and HEX controls.** The Fill or Stroke summary leads with a swatch, the solid HEX value or gradient type, and whole-paint opacity. The swatch opens Solid, Linear and Radial modes. The gradient editor pairs a 10 px track and pointed markers with linked rows for position, color and opacity. Track clicks or Add stop insert a sampled stop. Separate marker lanes preserve overlapping-stop access. A row swatch opens the shared spectrum, HEX copy and eyedropper. Remove stops from the rows on mouse or touch, or press Delete or Backspace on a focused marker. Geometry settings and the canvas-handle toggle live in the contextual editor. Imported SVG Override uses the shared controls and Preserve keeps Selection Colors.
- **Inspector selection controls.** [MaterialSelect](../src/components/MaterialSelect.tsx) anchors an animated listbox to its trigger outside scrolling inspector content. It keeps focus on the trigger while arrow navigation, Home and End, and typeahead move the active option. SVG specimens show the actual stroke style, cap and join. Prototype timing and Design select fields share control dimensions. Engine selection keeps the specialized logo and description layout.
- **HEX copy.** Every editable HEX field has a Material `content_copy` button immediately after its value and before the eyedropper where present. Success and failure use a fixed-size icon and a live announcement. Copy uses the supported clipboard API and does not write to project history or save state.
- **Hierarchy & Multi-Selection:** Expandable indented `Layers` tree with inline rename and cycle-safe drag/drop reparenting; canvas supports click, `Shift+Click`, marquee box, double-click enter group / `Ctrl+Click` deep select, `'none'` empty-canvas selection, and honest `Mixed` placeholders/badges in the Inspector. Cross-project paste maps Base and trimmed case-insensitive state names and cleanly omits unmatched source states.


### Font browsing and Text Motion

Keep the Fonts panel compact with Close and Search controls, a source selector and a scrollable list. Use family names as specimens, label fallback rendering, and load the directory
and visible specimens on demand. The [font catalog guide](font-catalog.md) records shared asset browser patterns and the production acceptance gate. Preserve the curated starter collection and the legacy fallback used by saved
projects. The versioned catalog index stores variants, scripts and extensible axes. Save selected metadata with
the text layer so reopening and exporting can work offline. Refresh the snapshot with
`node scripts/refresh-font-catalog.mjs` or pass a locally downloaded Google directory JSON as the first argument.
Without a snapshot, search tries the Google directory and then the Fontsource metadata mirror. Local fonts use the same contextual browser and shared typography controls. Import is opt-in, local specimens use the imported face, and missing assets get a recovery message. See [the font catalog](font-catalog.md) and [the Text Motion architecture](text-motion.md).

## Personalize and release history

Anchor Theme and Settings to the same panel height. Keep the tab indicator outside the switching content. Use the shared Material registry, compact version rows and one scrolling body. Release notes and historical entries start collapsed except when explicitly opened from the update banner. Preserve keyboard and touch disclosure and render untrusted release text as text.

## Interface entrances

Use the [shared interface sequence](../src/interfaceEntrance.ts) for route reveals. Reserve final layout space first. Composite opacity and independent translation or scale with native Web Animations and Motion spring samples. Keep this presentation outside the project engine, history, storage and compiler. Release effects on finish or unmount. Input settles the scene immediately. Skip travel and stagger for reduced motion, including changes during playback.

- Start alongside the navbar reveal after the logo lands. Show the Library hero, heading, filters and visible outer cards. Limit the first stagger to six cards at 75 ms intervals. Leave previews live and do not replay on search or filtering. Reuse this bounded pattern for future collections.
- Reveal Design in overlapping stages. Board opacity starts at entry. The workbar descends at 150 ms, panels slide inward at 250/300 ms, HUD and tools arrive at 380/400 ms. Leave the camera, coordinates and panel sizes fixed.
- Use one artwork presentation plane for the complete Design composition. Begin at 92% scale, settle to the authored size over 450 ms and wait for text resources before playback. Start no earlier than 550 ms on route entry. If resources stall for 1.6 seconds, skip the animation and show the normal renderer. Empty files skip the effect.
- Switching files plays only the artwork entrance. Keep Prototype, Preview, edits, history, selections, themes and autosave independent. Check the [browser sequence](../scripts/check-entrance-browser.mjs) with CAC_QA_CAPTURE set to a local evidence directory.

## Loading and progress

Follow the [Material loading indicator](https://m3.material.io/components/loading-indicator/overview) and [progress indicators](https://m3.material.io/components/progress-indicators/overview). The [shared components](../src/components/MaterialProgress.tsx) use original local SVG outlines inspired by the [AndroidX sequence](https://github.com/androidx/androidx/blob/androidx-main/compose/material3/material3/src/commonMain/kotlin/androidx/compose/material3/LoadingIndicator.kt) and [wavy progress guidance](https://developer.android.com/develop/ui/compose/components/progress). Rotate and interpolate seven equal-point shapes in a fixed box. Use primary on surface or on-primary-container on a circular primary container. Round stroke ends and use the secondary container for tracks. Include a status or progressbar name. Reduced motion removes rotation, morph and sweep while preserving status and measured fill.

Use [shared geometry](../src/components/progressGeometry.ts) based on [AndroidX wavy paths](https://github.com/androidx/androidx/blob/androidx-main/compose/material3/material3/src/commonMain/kotlin/androidx/compose/material3/WavyProgressIndicator.kt) and [Material examples](https://github.com/material-components/material-components-android/blob/master/docs/components/ProgressIndicator.md). Compute the active intervals first and draw only their complement on every frame, including wraparound. Allow 4 units of visible gap plus two round caps on 4-unit strokes. At zero draw only the track and any linear stop. At full progress close the circle without a seam and remove the track and stop.

### Progress dimensions

Translate 1 dp to 1 CSS px at reference size. Use [Material specifications](https://m3.material.io/components/progress-indicators/specs) and AndroidX [linear tokens](https://github.com/androidx/androidx/blob/androidx-main/compose/material3/material3/src/commonMain/kotlin/androidx/compose/material3/tokens/LinearProgressIndicatorTokens.kt), [circular tokens](https://github.com/androidx/androidx/blob/androidx-main/compose/material3/material3/src/commonMain/kotlin/androidx/compose/material3/tokens/CircularProgressIndicatorTokens.kt) and [motion tokens](https://github.com/androidx/androidx/blob/androidx-main/compose/material3/material3/src/commonMain/kotlin/androidx/compose/material3/tokens/MotionTokens.kt). Previous values come from 7c75a31 geometry. The responsive example uses the previous SVG scale factor 132/170.

| Measurement | Material / AndroidX | Previous CAC | R3 CAC |
| --- | --- | --- | --- |
| Active / track stroke | 4 / 4 dp | 4 / 4 px | 4 / 4 px |
| Round cap radius / clear gap | 2 / 4 dp | 2 / ≥4 px | 2 / ≥4 px |
| Trailing stop diameter / inset | 4 / 0 dp | 4 / 0 px | 4 / 0 px |
| Flat / wavy linear height | 4 / 10 dp | 10 / 10 px | 4 / 10 px |
| Linear amplitude | 3 dp | 3 px nominal | 3 px (6 peak to peak) |
| Measured / unknown wavelength | 40 / 20 dp | 40 / 20 px nominal | 40 / 20 px |
| OTA at 132 px, stroke / measured wavelength | 4 / 40 dp | 3.11 / 31.06 px | 4 / 40 px |
| Flat / wavy ring box | 40 / 48 dp | 40 / 48 px | 40 / 48 px |
| Track outside diameter in wavy box | 48 dp | 44.8 px | 48 px |
| Radial amplitude / target wavelength | 1.6 / 15 dp | 1.6 / 15 px nominal | 1.6 / 15 px target |
| Lobes at 48 / 17 px | 9 / minimum 5 | 9 / 9 | 9 / 5 |
| Wave travel | 1 wavelength/s | 1 wavelength/s | 1 wavelength/s |
| Amplitude transition | 500 ms at 10% and 95% thresholds | 10–15% and 90–95% ramps | 500 ms |
| Circular handoff | 300–600 ms by remaining rotation | 260 ms | 300–600 ms |

- Recompute the line from available width. Keep round caps, the stop and wavelength independent of panel width. Clip exact alternating quadratic half-waves at the active boundaries. Preserve the 1,750 ms linear and 6,000 ms circular cycles.
- Use tangent-continuous polar cubics as the SVG equivalent of the AndroidX rounded polygon. Round the circumference divided by target wavelength to whole lobes (nine at radius 22, about 15.36 px per lobe). Compact icon rings scale stroke and amplitude to fit and retain at least five lobes. Suppress subpixel path fragments.
- Use the [linear](https://github.com/androidx/androidx/blob/androidx-main/compose/material3/material3/src/commonMain/kotlin/androidx/compose/material3/internal/LinearWavyProgressModifiers.kt) and [circular](https://github.com/androidx/androidx/blob/androidx-main/compose/material3/material3/src/commonMain/kotlin/androidx/compose/material3/internal/CircularWavyProgressModifiers.kt) modifiers as motion references. Keep measured fill truthful. Only wave height transitions when crossing the thresholds.
- On startup move the live authored logo to its responsive navbar position over 480 ms after the one-second hold. Fade the loader first and stagger navigation on arrival. Reduced motion skips movement. Export reserves the final 660 ms inside the existing minimum for a success-only rotation to the top, full sweep and hold. Slow work stays indeterminate until success, then gets the same close. Keep unknown progress unnumbered. Bypass completion for cancellation, failure and cache hits.

- Reserve the branded full-screen presentation for startup. Use local indicators in file rows, confirmation actions, the source viewer and ZIP action. Keep the previous project safe until save succeeds. Do not obscure save failures, missing fonts or compatibility warnings.
- Only pass a fraction for measurable completed work. Unknown work stays indeterminate, including compilation and ZIP assembly. Never fabricate progress. Keep focus and prevent actions from using stale data.
- Start work immediately. Overlap one MAJOR_LOADING_MS window (1,000 ms from the first available frame) with startup, opening saved projects or templates, creation, confirmed conversion, uncached component output and ZIP preparation before browser handoff. Do not repeat the minimum after work or wait after download. Closing a completed creation or conversion presentation does not reverse its commit.
- [useOperation](../src/components/useOperation.ts) invalidates superseded work and aborts on unmount. Exclusive operations guard repeated submissions synchronously. Failures and cancellation bypass the presentation minimum. Small asynchronous operations only show local feedback while pending. Edits, zoom, pan, graph work, undo/redo, autosave and cached retrieval have no added wait.
