# Product story and plan

Swarup wants the freedom to design a small interaction visually and then use that exact component in a real project. Component as Code brings state-based prototyping, motion tuning, and React export into one free playground. Its first design test is a card whose icon moves with the card while its background can change independently.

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
- **Current editing model.** Playground opens to a blank drawing board (`layers: []`, single `Default` base state) and persists work-in-progress and exported components locally in browser `localStorage` so reloads resume cleanly and multiple builds can be managed via **Saved Components**. Layers retain their IDs across states. Default supplies property values, and each subsequent state stores overrides. Every state configures entry and exit delays plus multi-rule interactions across 11 triggers (`On click`, `On drag`, `While hovering`, `While pressing`, `Key / Gamepad`, `Mouse enter`, `Mouse leave`, `Mouse down`, `Mouse up`, `After delay`, `None`), actions (`Change to`, `Back`, `Play / Pause animation`, `Open link`, `None`), 8 animation types (`Instant`, `Dissolve`, `Smart animate`, `Move in`, `Move out`, `Push`, `Slide in`, `Slide out`), interactive Cubic Bézier & spring physics curves, and `stateOverride`.
- **Proposed first import scope.** Treat an SVG as one movable layer and preserve its internal artwork. Path editing can be reconsidered after the card workflow works.
- **Motion ownership.** Motion for React drives CAC application shell layout motion. Authored Playground components and exports support selectable **Framer Motion (`motion/react`)** (default), **Anime.js (`animejs`)**, or **zero-dependency CSS** physics and curve execution across Live Preview, standalone exports, starter ZIPs, and the isolated preview tab.
- **Standalone preview.** A new tab receives one in-memory export snapshot per launch. The generated component runs in an isolated document. Opening a new snapshot carries over the latest design edits. See the [hosting instructions](../README.md#host-the-standalone-preview).

## Delivery sequence

| Stage | Review outcome |
| --- | --- |
| 1 · Visual direction | Review one desktop editor frame with Hover and the component root selected. A reviewer can identify the selected state, selected object, and overridden properties. |
| 2 · Interaction design | Storyboard creation, state duplication, editing a connection, preview, and export. Confirm touch selection, hover exit, and what happens after selecting the card. |
| 3 · First end-to-end React implementation | Create Sam's card, preview it, reload the work, and run both copy-paste and ZIP exports in a fresh React project. Check that the exported interaction matches the preview. |
| 4 · A second component | Try a three-card spread to learn whether independent layer motion or richer timing controls belong in the next release. |

Use [the handoff](../handoff.md) to see which outcomes have actually been delivered.

## Future scope

- **Authoring and portability.** Configurable triggers and state transitions, editable spring and Bézier controls, JSON project import/export, and expanded SVG-to-React conversion with named TypeScript exports. The current SVG layer converter already exists.
- **Components and publishing.** A separate component registry repository, community publishing, a lantern theme switcher, and a distributable animated card stack. Evaluate Motion for React, Anime.js, GSAP, or Three.js per generated component when a use case warrants it.
- **Brand and assistance.** Explore anticipation, squash and stretch, and follow-through for contextual CAC logo reactions. A design assistant or chatbot is a later product decision.
- **Accounts and projects.** Optional GitHub OAuth, personal workspaces, and database-backed persistence.
