# Design guidelines

Use [the Material 3 web guidance](../skills/material-3/SKILL.md) when designing or reviewing the interface. The project copy includes six design references and the upstream license. Two Claude-specific command metadata fields were removed for Codex compatibility. [Upstream revision](https://github.com/hamen/material-3-skill/tree/14385f2bf3804d8779f8b4db2604211f1e70b4c1/skills/material-3)

## Typography

Compound controls own a single keyboard focus indicator. Pointer focus uses a semantic border or tonal change without shifting content. Keep the visible focus indicator clear in light, dark and custom themes, and leave canvas text editing and selection ink board-derived.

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

Use the shared numeric, color, dropdown and selection-control primitives with consistent dimensions and semantic tokens. Review actual inspector widths of 240, 260, 280, 320 and 375 px in light, dark and custom themes. Verify mouse, keyboard, touch and hybrid input, plus spring and reduced-motion behavior. Use official Material Symbols where they fit the action and accurate SVG specimens when the control represents stroke geometry.

The [approved UI refinements](improvements.md#approved-post-53-ui-refinements) document the shared controls. The compact gradient editor follows Material Design contrast and interaction principles for the track, markers and row actions.

Check browser viewports separately at those same five widths. Let navigation text, Library filters and workspace
actions reflow when space runs out. Keep dialog and popover controls within the viewport.

Playground fits the dynamic viewport. Its workbar and state dock reserve their actual space, while the inspector and
Layers/My Files scroll internally. The Library and other website pages retain normal document scrolling.
Use two precision columns when both fields fit their numbers, units, steppers and inline Reset. Base fallback
decisions on available inspector width. Show stroke caps and joins where the geometry can render their effect.

Use shared Material sliders for standard scalar ranges. Keep active and inactive tracks distinct, separated by a
vertical handle. The hue and saturation controls and multi-stop track retain their color information and interaction.

Drawing board appearance is project-specific and independent of theme and authored artwork. The default is
`#EEEDE7`. Derive editor overlays, cursor tones and transparent text-editing boundaries from the board. Preserve
actual text paint, and omit editor-only controls from Preview, thumbnails and exports. Use the official Material
Symbols Outlined `title` for the Text tool and native text layer. Native text animation is edited in Prototype.

Position groups the alignment reference, horizontal and vertical alignment, contextual distribution, Cartesian
coordinates, orientation and Center. Dimensions and appearance contain size, scale, opacity and applicable geometry.
Numeric units follow the intrinsic value, leaving any extra space before the steppers. Reserve enough room for both
gradient stop percentages and a six-digit HEX value with Copy. At very narrow widths, wrap the row's controls.

Shared precision fields keep inherited-value controls on a single row. The property icon acts as a horizontal scrub target, followed by the conditional reset icon, numeric value, unit and steppers. Reset is independent of the scrub handle. Default and overridden fields share the same height. Cartesian Center (0, 0) uses a Material Symbol button with a tooltip and keyboard access.

Use a neutral inline Material Reset glyph with the optical size of the property icon and visible hover and focus
treatment. Give editable HEX fields a shared outline and integrated Copy before the eyedropper. Keep clipboard
feedback in the same action and announce it without changing authored color or history.

Keep one saturation and brightness spectrum and hue slider across paint modes and stop selections. Place them
above the gradient track and compact stop rows. The marker and row swatch select the stop. Each row keeps position,
HEX, opacity and removal directly accessible. Keep whole-paint opacity in the paint summary. Open gradient
coordinates and canvas editing options from the contextual settings icon. Measure 8–12 CSS px of clearance between
the hue handle and gradient track where practical.

## Applying Material 3 to the editor

Use Motion for React for application layout changes. The existing CSS determines each layout's final size and position. Use the shared [layout spring](../src/motion.ts) for expanding navigation and, when needed, panels, shared elements, and repositioning, and use a dedicated restrained `selectionSpring` inside per-instance scoped `LayoutGroup` containers ([AnimatedSegmentedControl](../src/components/AnimatedSegmentedControl.tsx)) for single-row mutually exclusive pill selectors so the active background glides continuously across variable-width options (`Design/Preview`, `Design/Prototype`, Export view & `TSX/JSX`, Symbol family, Library Hero pose / `Component origin`, Personalize `Light/Dark/System`, and single-row desktop navigation) using semantic MD3 surface/container tokens (falling back safely on wrapping multi-row category chips or reduced motion). On mobile (`<= 820px`), the navigation drawer renders capsule pills (`9999px` radius) inside one seamless sticky translucent `.topbar` (`var(--topbar-bg)` + `backdrop-filter: blur(12px)`) animating natural content height smoothly on toggle and reversal without seams. Replace horizontal cramped engine pills with a reusable accessible [AnimationEngineSelector](../src/components/AnimationEngineSelector.tsx) dropdown paired with `28–30px` logos and centralized [engine registry](../src/playground/engines.ts) metadata. Bottom state cards preserve compact matched `Add state` dimensions and `title` + ellipsis truncation without dock rename clutter, while Prototype Inspector `State Settings` (`PrototypePanel.tsx`) provides minimal click-to-edit inline renaming (`Base · <name>` + Enter/blur commit, Escape cancel, validation) matching the topbar file-name UX. Keep the brand and controls at their natural proportions during a layout transition. Respect the system reduced-motion setting. Leave Material Symbol fill transitions in CSS. Add modal, stagger, and gesture presets when there is an actual interaction to review.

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
- **Layer timing in Prototype.** Within an expanded Smart animate interaction, show Layer timing when one layer or group is selected. Use the existing number fields and curve controls. Empty fields display the inherited value as a placeholder. Layer opacity has its own fieldset, and child staggering appears only for groups. Reset returns the selected layer to inherited timing for the current interaction.
- **Native stroke trim.** The Design inspector shows start, end and signed offset as percentages and a forward/reverse selector when a native path is selected. The drawing board and state thumbnails display the selected state's stroke window independently of fill.
- **Decorative stroke.** Native shapes and paths offer Solid, Dashed and Dotted when a stroke is present. Dashed exposes dash and gap length. Dotted exposes gap length and shows its effective Round cap. Dash offset is available for both patterns. These local pixel fields are independent of the percentage-based reveal controls.
- **Progressive selection.** Under Select (V), rapid clicks on the same artwork descend one group at a time. Click again on the selected native vector to edit its points. Ctrl/Cmd-click selects the hit layer directly, and Escape exits point editing.
- **Pen completion and continuation.** Enter commits the open path. P again, V, other toolbar tools and editor controls such as Export commit a valid draft before acting. Click the starting anchor to close. Escape or Backspace discards unfinished work. A single-anchor draft is discarded on completion. In point editing, the larger open endpoints indicate where drawing can resume. Select one and press P to extend that contour in its current geometry scope.
- **My Files.** The folder disclosure above Layers starts collapsed. Its scrollable list highlights the open project and offers open, new, duplicate and delete. Rename through the title in the workbar. Clicking the canvas or inspector closes the list while preserving the intended interaction. Escape closes it when an active editor input, Pen draft or menu has priority. The drawer and active-row highlight use shared springs and respect reduced motion.
- **Filename and local save status.** Click or keyboard-activate the filename to edit inline. Enter and blur commit, and Escape cancels. The title truncates at narrow widths and keeps its full accessible name. Non-interactive Unsaved, Saving, Saved and Save failed pills sit beside it, with a polite live announcement. Saved appears for 1.6 seconds after a successful write and collapses with the shared spring. Reduced motion removes the collapse animation and spinner rotation. My Files offers Retry local save after a failure and keeps the current project open if saving prevents a switch.
- **Layer stack.** The top item is frontmost at every group depth. Drop above to bring artwork forward, below to send it backward and on a group's center to nest at its front. The Root row drops to the front of the root stack.
- **Alignment.** Design shows six alignment actions for visible layer selections. Multi-selection defaults to its combined bounds. A common parent group and the root artwork are available references where applicable. Three or more eligible layers expose equal-gap distribution.
- **Orientation.** The same Design section offers horizontal and vertical flips and clockwise and counterclockwise quarter-turns. Single layers use their pivot. Multiple layers rotate and flip together around their combined bounds center. State-specific flips switch immediately, while ordinary motion keeps its authored timing.
- **Precision inspector.** [NumberInput](../src/components/PrecisionInput.tsx) serves Design geometry, stroke and paint, Selection Colors, Prototype timing, spring values and individual Bézier coordinates. Drag the leading property icon horizontally to preview a change. Shift adjusts coarsely and Alt finely. Release commits one undo step. Escape, pointer cancellation, lost capture and window blur discard the preview. Reset sits between the property icon and value. Mixed and inherited values retain their blank field treatment. At narrow widths, whole fields wrap as a unit.
- **Compact precision.** Gradient stop and paint percentages use the percent unit as the drag handle and retain typing and arrow keys in the compact row. The Selection Colors opacity slider, curve graphs, Bézier tuple paste and canvas zoom buttons remain available. Cartesian Center uses the existing Material center glyph and accessible name.
- **Drawing board background.** Clear artwork selection in Design to expose the shared color controls. Design and Playground Preview use the project's saved color or warm paper `#EEEDE7`, independent of application appearance or palette. Reset to default background clears the override. Design grid, axes and coordinates adapt to the resolved color. Artwork, thumbnails, Library cards and standalone exports keep their own rendering.
- **Native typography.** The selected text layer exposes a full-width family trigger, available variant beside font size, compact line height and tracking, and graphical horizontal and vertical alignment. Type settings offers line-height Auto, pixels and percent, and tracking pixels or percent of font size. Existing unitless line heights and logical start/end keep their original behavior. Justification applies to wrapping text. Fixed frames clip overflow and use top alignment when the content is taller than the frame. Text animation stays in Prototype. Typography remains shared across states. Automatic frame sizing and dedicated text Fill remain in progress.
- **Text frame placement.** Drag with the Text tool to author a frame in the active parent's coordinate space. The inline editor and committed layer share that frame. An empty draft creates no layer. Click placement continues to use the legacy fixed frame until Auto width ships.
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
