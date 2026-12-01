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
- Keep Material Symbols as the primary application UI icon system; render technology brand marks exclusively through [TechStackLogo](../src/components/TechStackLogo.tsx) (selectively extracted at build time from `tech-stack-icons`, plus explicit local fallbacks) for supported export formats and animation engines only.

## Applying Material 3 to the editor

Use Motion for React for application layout changes. The existing CSS determines each layout's final size and position. Use the shared [layout spring](../src/motion.ts) for expanding navigation and, when needed, panels, shared elements, and repositioning. Keep the brand and controls at their natural proportions during a layout transition. Respect the system reduced-motion setting. Leave Material Symbol fill transitions in CSS. Add modal, stagger, and gesture presets when there is an actual interaction to review.

Authored component motion and interactive state transitions support [interactive curve and spring math](../src/playground/motionMath.ts), [live physics rendering](../src/playground/LiveAnimatedComposition.tsx), and [state-machine runtime controls](../src/playground/useStateMachine.ts), allowing **Framer Motion**, **Anime.js**, or **CSS** parity between the Playground and standalone exports. Shape authoring flows from a single centered **Add shape** toolbar trigger into [ShapeModal](../src/playground/ShapeModal.tsx) (matching [IconsModal](../src/playground/IconsModal.tsx) modal tokens and layout), backed by the typed registry in [shapes.ts](../src/playground/shapes.ts). Box primitives preserve classic CSS border/radius composition while non-rectangular polygons, lines, arcs, arrows, rings, and crosses render canonical pixel-space SVG paths across canvas, thumbnails, live engine renderers, and exports, exposing only shape-relevant controls and reusing [ColorSpectrumPicker](../src/components/ColorSpectrumPicker.tsx) inside the Inspector.

Use semantic Material 3 roles for color, type, shape, elevation, and motion so built-in seasonal palettes, custom dynamic seed themes, and light/dark appearances replace application chrome tokens cleanly via [PersonalizeLauncher](../src/components/PersonalizeLauncher.tsx) and the floating bottom-left Material Symbols `palette` button. Pre-generated built-in palettes (`Autumn`, `Winter`, `Spring`, `Summer`, `Blossom`, `Midnight`), deterministic Northern Hemisphere seasonal scheduling (`Auto`), and a zero-FOUC pre-init script resolve in pure TypeScript (`cac.personalize.v1`), while `@material/material-color-utilities` lazy-loads only when opening the custom seed creator with its interactive [ColorSpectrumPicker](../src/components/ColorSpectrumPicker.tsx). Keep component-owned shape/SVG/icon colors, saved projects, exported code, and the neutral `#eeede7` artboard paper strictly independent of the application theme.

## Visual acceptance fixture (Tilt Card scenario)

The Playground opens to an empty drawing board (`Default` state, zero layers) for blank-canvas authoring. For visual review and multi-state export regression checks (`createTiltCardFixture`), compose a desktop frame with the **Hover** state active: use the left panel for a component root with **Card** and **Icon** children, the center for the tilted card, and the right panel for its properties, with **Default**, **Hover**, and **Selected** thumbnails below the canvas.

The first review should answer three questions.

- Can a designer find where to rotate the whole component and where to recolor just the card?
- Can they identify which properties were changed in Hover, including without relying on color alone?
- Does the canvas artwork stay legible beside the editor controls in the proposed theme?

Palette, panel proportions, and final theme variants are open for Swarup's review.
