# Component as Code handoff

**Checkpoint:** 2026-12-01 (Kolkata) · `feature/firstcommit-v1.0` · first local UI, pre-release.

**Resume here:** Review the first React + TypeScript UI. On Windows, [Start-Component-as-Code.cmd](Start-Component-as-Code.cmd) starts Vite and opens the app on port 4317. The terminal equivalent from the clone is `npm run dev -- --open`. Start in the library, then open Playground to review Sam's card in **Hover**.

## The story

Component as Code is a planned free, React-first playground for designers who want to use the interaction they design in a real project. Sam's example is the reference journey. He places a custom SVG icon on a white rounded card, aligns it with snapping guides, and creates **Default**, **Hover**, and **Selected** states. On hover the whole card tilts 30° and grows slightly. On click or tap it settles back and turns green while the icon keeps its color. Sam tunes each transition with a spring or Bézier curve, tries it live, then copies TSX or JSX or downloads a runnable starter ZIP.

## What exists and what works

| Area | State at this checkpoint |
| --- | --- |
| Product and design | The [product plan](docs/product.md) captures the journey, authoring model, open decisions, and milestones. The [design guidelines](docs/design.md) specify typography, icon behavior, theme roles, and first-screen review criteria. |
| Design references | The repository includes the Material 3 guide, six local reference documents, and the upstream license. A new collaborator can read them directly from the checkout. |
| Library | Six bundled sample studies with category filters, search, interactive detail previews, and a CSS card arrangement that can switch between Stack, Fan, and Spread. |
| Playground | Sam's fixed three-state card, component and child selection, rotation, scale, card and icon color controls, and an interactive hover/click preview. Edits last while the playground stays mounted. SVG import, arbitrary layers or states, spring/Bézier editing, saved projects, and code/ZIP export are future work. |
| Community | Contribute describes the review process and links to GitHub's pull-request comparison page. Buy me a coffee displays its pending state until Swarup supplies a valid HTTPS destination in `VITE_SUPPORT_URL`. Marketplace purchases are planned. |

**Changes in this checkpoint.** Built the four screens in TSX, bundled Google Sans Flex and Material Symbols, and added a Windows localhost launcher. The replaceable logo is the `widgets` symbol in [the shared UI](src/ui.tsx). Preview artwork uses live markup and CSS.

**Verification.** `npm run build` passed strict TypeScript checking and the Vite production build. All four screens rendered in a React smoke check. The running Vite process returned HTTP 200 for the entry page, TSX entry module, and both fonts. Chrome on the Windows desktop could not reach the isolated server. Desktop visual and interaction checks remain pending until the app runs in the user's terminal.

## Design decisions to carry forward

- Use Google Sans Flex throughout the app UI with optical sizing on and `slnt 0`, `wdth 100`, `ROND 0`. Use Material Symbols Outlined. Hovering a button smoothly changes its icon's fill from 0 to 1. Keyboard focus gets the same fill and a visible focus ring.
- Use Material Design 3 semantic roles so the editor can be rebranded later. Keep canvas artwork colors independent of the editor theme. The palette and panel proportions are open.
- Give whole-component and individual-layer selection distinct treatments in the design. Shared layer identity with per-state overrides is a **proposal** to review. First-release SVG editing granularity, local saving, and the animation library remain open.

## Next review

1. Open the existing playground with **Hover** active and the component root selected. Review the tilted card, layer hierarchy, and state controls at desktop and mobile sizes.
2. Ask Swarup to identify where he would rotate the whole component, recolor just the card, and reset only the Hover rotation. Use those answers to revise the visual hierarchy.
3. After visual review, map the remaining screens and state transitions. Confirm the selection and touch behavior before implementation.

## Continuing in another chat

Open [the repository](https://github.com/SwarupCreates/component-as-code) on the checkpoint branch, or send this file to the new assistant. Have it compare the handoff with the current checkout and read [the contributor instructions](AGENTS.md) before editing. For **each push or release**, update this file against the outgoing changes, record actual verification and outstanding issues, and include it in the pushed or tagged commit. Confirm the remote revision after publication.
