# Component as Code

Component as Code is a free, React-first editor in the design stage. The goal is to let a designer combine shapes and SVGs, define how a component responds to interactions, and take the resulting animation into a React project.

Imagine a card with a custom icon. On hover the whole card tilts. On click it settles back and turns green. The editor should let the designer author those three appearances, tune the transitions by feel, and export the component they just previewed.

The first review build has four destinations: a library of six interactive studies, a playground for Sam's tilt card, a GitHub contribution guide, and a support page. The interface uses React, TypeScript (TSX), and Vite. The component artwork is rendered in the browser.

## Run locally

On Windows, double-click [Start-Component-as-Code.cmd](Start-Component-as-Code.cmd) to start the server and open the browser. Keep its terminal open while reviewing. To start from a terminal instead, use Node 22.12 or later and run:

```sh
npm ci
npm run dev
```

Open [Component as Code on localhost](http://127.0.0.1:4317/). Use `npm run build` for strict type checking and a production build. The support page accepts an optional HTTPS donation address through `VITE_SUPPORT_URL` in `.env.local`. Restart Vite after changing it.

| To find | Read |
| --- | --- |
| Current state, verified work, open questions, and where to resume | [Project handoff](handoff.md) |
| Sam's journey, planned features, and delivery sequence | [Product story and plan](docs/product.md) |
| Typography, icons, theming, and first-screen brief | [Design guidelines](docs/design.md) |
| Contributor instructions and the push/release handoff procedure | [AGENTS.md](AGENTS.md) |

The project uses the [MIT license](LICENSE). The bundled Material 3 reference retains its [upstream license](skills/material-3/LICENSE).
