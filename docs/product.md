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
| Take the code | Sam chooses React and TSX or JSX. He can copy the component or download a starter ZIP with the assets, dependencies, and instructions needed to run it locally. |

## Authoring concepts

| Concept | Meaning for Sam |
| --- | --- |
| Layer | An editable object such as the rectangle or SVG. Selecting the root moves the composition as a group. Selecting a child changes just that object. |
| State | A named appearance of the same component. A newly added state initially looks like its source state. |
| Transition | A direction, trigger, and motion setting between two states. The order of thumbnails supports editing. Visitors can take any interaction Sam has defined. |

## Decisions and proposals

- **Established direction.** Start with a beautiful editor before implementing interactions. Use Material Design 3, Google Sans Flex, and Material Symbols Outlined with animated fill on button hover. React is the first export target. Other frameworks are a later possibility.
- **Proposed editing model.** Give each layer a shared identity across states. Let Default supply unchanged property values and show which values a state overrides. For example, changing the icon in Default should fix all three states unless Sam explicitly changed that property in one of them. Validate this in the mockup before committing to a data model.
- **Proposed first import scope.** Treat an SVG as one movable layer and preserve its internal artwork. Path editing can be reconsidered after the card workflow works.
- **Decisions for implementation.** Local-first saving and Motion for React are candidates. The save format, animation dependency, export API, and runtime behavior for interrupted transitions remain open.

## Delivery sequence

| Stage | Review outcome |
| --- | --- |
| 1 · Visual direction **(current)** | Review one desktop editor frame with Hover and the component root selected. A reviewer can identify the selected state, selected object, and overridden properties. |
| 2 · Interaction design | Storyboard creation, state duplication, editing a connection, preview, and export. Confirm touch selection, hover exit, and what happens after selecting the card. |
| 3 · First end-to-end React implementation | Create Sam's card, preview it, reload the work, and run both copy-paste and ZIP exports in a fresh React project. Check that the exported interaction matches the preview. |
| 4 · A second component | Try a three-card spread to learn whether independent layer motion or richer timing controls belong in the next release. |

Use [the handoff](../handoff.md) to see which outcomes have actually been delivered.
