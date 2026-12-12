# Product story and plan

Swarup wants the freedom to design a small interaction visually and then use that exact component in a real project. Component as Code brings state-based prototyping, motion tuning, and React export into one free playground. Its first design test is a card whose icon moves with the card while its background can change independently.

Published browser builds check for a new deployment and offer to save and reload. If the current project cannot be saved, reload stays blocked. Updates preserve the browser's project, theme and imported font storage.

Native text can grow to fit a short label, wrap within a resizable paragraph width, or stay in a fixed frame. Typography and independently adjustable text Fill are editable in Playground and represented in generated components. Library previews fit each component's artwork across representative states, with controls such as Lantern sound kept at interface scale.

Rich text supports individual letters and words within one editable layer. Playground Preview can animate compatible axes of a verified variable font. Animated typography in generated code and Standalone Preview remains scheduled for A4. See [Text Motion](text-motion.md).

## Sam's journey

| Step | Intended experience |
| --- | --- |
| Enter the playground | Sam opens **Playground** from the portal navigation. The central add action creates his component with a **Default** state. |
| Compose the component | He adds a rectangle, sets its dimensions, radius, fill, border, and shadow, then imports `ico.svg` as a second layer. Magnetic center guides help him align the icon on the card. |
| Design Hover | **Add state** starts from the appearance Sam is viewing. He names the new state **Hover**, selects the component root, rotates it 30°, and scales it slightly. The card and icon move together. |
| Design Selected | Sam duplicates Hover. He restores the root's original angle and scale, selects only the rectangle, and changes its fill from white to green. |
| Connect the states | In **Animate**, he maps pointer entry and exit to Hover and Default. Click or tap can reach Selected from either Default or Hover, so touch users can select the card directly. He chooses a spring or a timed Bézier curve for each transition. |
| Preview and refine | In **Preview**, he hovers, leaves midway, or clicks while the card is moving. He returns to a state to edit its appearance or to the connection to edit its motion. |
| Take the code | Sam chooses React TSX or JSX. He can copy or download the component, download a runnable starter ZIP, or open the exact generated implementation in its own tab to inspect the DOM and test responsive behavior. |

## Authoring concepts

| Concept | Meaning for Sam |
| --- | --- |
| Layer | An editable object such as the rectangle or SVG. Selecting the root moves the composition as a group. Selecting a child changes just that object. |
| State | A named appearance of the same component. A newly added state initially looks like its source state. |
| Transition | A direction, trigger, and motion setting between two states. The order of thumbnails supports editing. Visitors can take any interaction Sam has defined. |

## Decisions and proposals

- **Established direction.** Start with a beautiful editor before implementing interactions. Use Material Design 3, Google Sans Flex, and Material Symbols Outlined with animated fill on button hover. React is the first export target. Other frameworks are a later possibility.
- **Current editing and library model.** Component Library presents interactive, searchable, filterable components backed by a typed local registry supporting both handcrafted React components (`Cloud Stack` reference preview) and Playground-generated components (`Tilt Card`), complete with lazy isolated previews, error boundaries, and direct one-click opening into **Playground** (`Inspect & code` -> `#playground`) as isolated cloned copies (with a confirmation guard when browser storage is blocked). Playground handles all visual editing, live multi-engine preview, TSX/JSX export inspection, starter ZIP downloads, and sandboxed new-tab previews without duplicating those controls in the Library. Playground opens to a blank drawing board (`layers: []`, single `Default` base state), persists work-in-progress and exported components locally in browser `localStorage`, and supports 27 predefined shapes/curves plus imported SVGs. Layers retain IDs across states while Default supplies fallback values and variants store overrides. Each interaction configures trigger, action, destination, animation type, interactive Cubic Bézier or spring physics curves, duration, and a single `Delay` across 11 triggers, 5 actions, 8 animation types, and `stateOverride`.
- **Proposed first import scope.** Treat an SVG as one movable layer and preserve its internal artwork. Path editing can be reconsidered after the card workflow works.
- **Motion ownership.** Choose Framer Motion, Anime.js or CSS when creating a project. Existing projects keep their saved choice, and projects without one use Framer Motion. The project engine drives Preview and derived exports. The Design canvas and CAC interface motion remain shared. Change engines through My Files and confirm the compatibility review. [Engine architecture](engines.md).
- **Standalone preview.** A new tab receives one in-memory export snapshot per launch. The generated component runs in an isolated document. Opening a new snapshot carries over the latest design edits. See the [hosting instructions](../README.md#host-the-standalone-preview).

## Delivery sequence

The [approved roadmap](roadmap.md#execution-order) places the directed interaction graph and visual Prototype workspace after ENG-01 and ahead of animated typography export parity. The roadmap also records the homepage and Components experience, responsive layout, exports, performance, portability, cloud and registry work.

| Stage | Review outcome |
| --- | --- |
| 1 · Visual direction | Review one desktop editor frame with Hover and the component root selected. A reviewer can identify the selected state, selected object, and overridden properties. |
| 2 · Interaction design | Storyboard creation, state duplication, editing a connection, preview, and export. Confirm touch selection, hover exit, and what happens after selecting the card. |
| 3 · First end-to-end React implementation | Create Sam's card, preview it, reload the work, and run both copy-paste and ZIP exports in a fresh React project. Check that the exported interaction matches the preview. |
| 4 · A second component | Try a three-card spread to learn whether independent layer motion or richer timing controls belong in the next release. |

Use [the handoff](../handoff.md) to see which outcomes have actually been delivered.

## Future scope

- **Authoring and portability.** Configurable triggers and state transitions, editable spring and Bézier controls, JSON project import/export, and expanded SVG-to-React conversion with named TypeScript exports. The current SVG layer converter already exists.
- **Components and publishing.** Community Works will replace Component Library as the public discovery surface for official and user-published components. Guests can preview, remix and export. Publishing through Playground uses a GitHub repository owned by the author. Contribute remains focused on the CAC platform. The lantern theme switcher and distributable animated card stack remain product studies. [Community Works and publication](registry.md)
- **Brand and assistance.** Explore anticipation, squash and stretch, and follow-through for contextual CAC logo reactions. A design assistant or chatbot is a later product decision.
- **Accounts and projects.** CAC remains free, open source and usable without an account. Projects are local-first and portable as proposed `.cac` files. GitHub is the primary identity for publishing. Connecting a user-owned Google Drive is optional and subject to provider review. D1 is proposed for community metadata. [CAC Cloud roadmap](cloud.md)
