# Design guidelines

Use [the Material 3 web guidance](../skills/material-3/SKILL.md) when designing or reviewing the interface. The project copy includes six design references and the upstream license. Two Claude-specific command metadata fields were removed for Codex compatibility. [Upstream revision](https://github.com/hamen/material-3-skill/tree/14385f2bf3804d8779f8b4db2604211f1e70b4c1/skills/material-3)

## Typography

Use Google Sans Flex for the application UI, including editor labels, menus, buttons, tooltips, and numeric inputs. Map Material 3 type roles to this family. In the editor, use a title role for the component name, label roles for actions, and body roles for property values.

```css
@import url('https://fonts.googleapis.com/css2?family=Google+Sans+Flex:opsz,wght@1..144,1..1000&display=swap');

:root {
  font-family: "Google Sans Flex", sans-serif;
  font-optical-sizing: auto;
  font-style: normal;
  font-variation-settings: "slnt" 0, "wdth" 100, "ROND" 0;
}
```

Set weight per type role. Form controls inherit the application typography.

## Button icons

Use Google Material Symbols Outlined for application icons. Request the variable `FILL` range with [the Google Fonts stylesheet](https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:FILL@0..1&display=block).

- Start every enabled button icon at `"FILL" 0`. Hovering anywhere on the button animates its icon to `"FILL" 1`. Leaving returns it smoothly to outline. Keep weight, optical size, and the icon's box stable in both directions.
- Apply the same fill on keyboard focus and keep a visible focus ring. On touch, use the pressed state for feedback. Disabled controls keep their resting appearance.
- Use the Material short motion token for the transition on `font-variation-settings`. With reduced motion enabled, show the target state immediately. Give icon-only buttons an accessible name.
- Keep Material Symbols as the primary application UI icon system (using `stylus_fountain_pen` for the top-right Design mode toggle, `colorize` for global eyedropper sampling via [EyedropperButton](../src/components/EyedropperButton.tsx), and `palette` for CAC Personalize); render technology brand marks exclusively through [TechStackLogo](../src/components/TechStackLogo.tsx) (selectively extracted at build time from `tech-stack-icons`, plus the user-supplied theme-aware Anime.js circular SVG that swaps `#000000`/`#FFFFFF` between dark and light themes while keeping `#EB5049`) for supported export formats and animation engines only.

## Applying Material 3 to the editor

Use Motion for React for application layout changes. The existing CSS determines each layout's final size and position. Use the shared [layout spring](../src/motion.ts) for expanding navigation and, when needed, panels, shared elements, and repositioning, and use a dedicated restrained `selectionSpring` inside per-instance scoped `LayoutGroup` containers ([AnimatedSegmentedControl](../src/components/AnimatedSegmentedControl.tsx)) for single-row mutually exclusive pill selectors so the active background glides continuously across variable-width options (`Design/Preview`, `Design/Prototype`, Export view & `TSX/JSX`, Symbol family, Library Hero pose / `Component origin`, Personalize `Light/Dark/System`, and single-row desktop navigation) using semantic MD3 surface/container tokens (falling back safely on wrapping multi-row category chips or reduced motion). On mobile (`<= 820px`), the navigation drawer renders capsule pills (`9999px` radius) inside one seamless sticky translucent `.topbar` (`var(--topbar-bg)` + `backdrop-filter: blur(12px)`) animating natural content height smoothly on toggle and reversal without seams. Replace horizontal cramped engine pills with a reusable accessible [AnimationEngineSelector](../src/components/AnimationEngineSelector.tsx) dropdown paired with `28–30px` logos and centralized [engine registry](../src/playground/engines.ts) metadata. Bottom state cards preserve compact matched `Add state` dimensions and `title` + ellipsis truncation without dock rename clutter, while Prototype Inspector `State Settings` (`PrototypePanel.tsx`) provides minimal click-to-edit inline renaming (`Base · <name>` + Enter/blur commit, Escape cancel, validation) matching the topbar file-name UX. Keep the brand and controls at their natural proportions during a layout transition. Respect the system reduced-motion setting. Leave Material Symbol fill transitions in CSS. Add modal, stagger, and gesture presets when there is an actual interaction to review.

Authored component motion and interactive state transitions support [interactive curve and spring math](../src/playground/motionMath.ts), [live physics rendering](../src/playground/LiveAnimatedComposition.tsx), and [state-machine runtime controls](../src/playground/useStateMachine.ts), allowing **Framer Motion**, **Anime.js**, or **CSS** parity between the Playground and standalone exports. Each prototype interaction owns one `Delay` (`after-delay` waits on trigger delay; all transition actions use `transition.delayMs` with independent forward/reverse rules and pre-commit cancellation on interruption), organized logically around Trigger, Action, Destination, Animation Engine, Animation, Easing/Spring, Duration, and Delay. Shape authoring flows from a single centered **Add shape** toolbar trigger into [ShapeModal](../src/playground/ShapeModal.tsx) (matching [IconsModal](../src/playground/IconsModal.tsx) modal tokens and layout), backed by the typed registry in [shapes.ts](../src/playground/shapes.ts). The [Component Library](../src/Library.tsx) pairs live interactive cards with a dual-origin provider ([registry.ts](../src/library/registry.ts) supporting both handcrafted React modules (`Cloud Stack`) and Playground projects (`Tilt Card`)), lazy preview rendering inside isolated error/motion/theme boundaries ([LibraryPreview.tsx](../src/library/LibraryPreview.tsx)), explicit editability notices where handcrafted code exceeds current Playground schema capabilities, and direct Playground handoff via `#playground` routing ([main.tsx](../src/main.tsx), [storage.ts](../src/playground/storage.ts), and [cloudStackTemplate.ts](../src/library/templates/cloudStackTemplate.ts)) instead of duplicating inspection/export modals inside Library. Box primitives preserve classic CSS border/radius composition while non-rectangular polygons, lines, arcs, arrows, rings, and crosses render canonical pixel-space SVG paths across canvas, thumbnails, live engine renderers, and exports, exposing only shape-relevant controls and reusing [ColorSpectrumPicker](../src/components/ColorSpectrumPicker.tsx) and [EyedropperButton](../src/components/EyedropperButton.tsx) (with `EyeDropper` feature detection + safe page/canvas sampling fallback) across Shape/SVG Fill & Stroke and Personalize seed slots.

Use semantic Material 3 roles for color, type, shape, elevation, and motion so built-in seasonal palettes, custom dynamic seed themes, and light/dark appearances replace application chrome tokens cleanly via [PersonalizeLauncher](../src/components/PersonalizeLauncher.tsx): on desktop via the floating bottom-left `palette` FAB and popover, and on mobile (`<= 820px`) via the mobile navigation Personalize capsule opening a full-width translucent frosted-glass bottom sheet (`top grab handle`, safe-area padding, close/scrim/Escape dismissal). Pre-generated built-in palettes (`Autumn`, `Winter`, `Spring`, `Summer`, `Blossom`, `Midnight`), deterministic Northern Hemisphere seasonal scheduling (`Auto`), and a zero-FOUC pre-init script resolve in pure TypeScript (`cac.personalize.v1`), while `@material/material-color-utilities` lazy-loads only when opening the custom seed creator with its interactive [ColorSpectrumPicker](../src/components/ColorSpectrumPicker.tsx). Keep component-owned shape/SVG/icon colors, saved projects, exported code, and the neutral `#eeede7` artboard paper strictly independent of the application theme.

## Visual acceptance fixture (Tilt Card scenario)

The Playground opens to an empty drawing board (`Default` state, zero layers) for blank-canvas authoring. For visual review and multi-state export regression checks (`createTiltCardFixture`), compose a desktop frame with the **Hover** state active: use the left panel for a component root with **Card** and **Icon** children, the center for the tilted card, and the right panel for its properties, with **Default**, **Hover**, and **Selected** thumbnails below the canvas.

The first review should answer three questions.

- Can a designer find where to rotate the whole component and where to recolor just the card?
- Can they identify which properties were changed in Hover, including without relying on color alone?
- Does the canvas artwork stay legible beside the editor controls in the proposed theme?

Palette, panel proportions, and final theme variants are open for Swarup's review.
