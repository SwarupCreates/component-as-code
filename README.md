# Component as Code

Component as Code is a free, React-first visual editor. Combine shapes, Material icons and uploaded SVGs, design the component's states, and export the interaction into a React project.

The Playground opens with an empty drawing board (`Default` state) and saves drafts and exports locally in your browser so reloads resume where you left off. Use **Export code** to copy or download the component, download a runnable starter ZIP, or open the generated component in its own browser tab. TSX is the default and JSX is also available.

The application has four destinations: a library of six interactive studies, the Component Playground, a GitHub contribution guide, and a support page. The interface uses React, TypeScript (TSX), and Vite. The component artwork is rendered in the browser.

## Run locally

On Windows, double-click [Start-Component-as-Code.cmd](Start-Component-as-Code.cmd) to start the server and open the browser. If Component as Code is already running on port 4317, the launcher opens it in the browser. Keep the server terminal open while reviewing. To start from a terminal instead, use Node 22.12 or later and run each command on its own line:

```sh
npm ci
npm run dev
```

Open [Component as Code on localhost](http://127.0.0.1:4317/). Use `npm run build` for strict type checking and a production build. The support page accepts an optional HTTPS donation address through `VITE_SUPPORT_URL` in `.env.local`. Restart Vite after changing it.

## Deploy to GitHub Pages

The GitHub Actions workflow builds the app into `dist/` with the `/component-as-code/` base path, then publishes that artifact. In the repository's **Settings → Pages**, set **Build and deployment → Source** to **GitHub Actions**. Push to `main` or `feature/firstcommit-v1.0` to deploy; the workflow can also be started manually from the Actions tab.

## Check exports

Run `npm run check:exports` for the generator, SVG IDs and ZIP contents. For the browser acceptance checks, install WebKit once with `npx playwright-core install webkit`, then run `npm run build` and `npm run check:browser`. The browser check serves the built site on a temporary loopback port.

## Host the standalone preview

Vite supplies the required response headers in development and with `npm run preview`. On a static host, serve `dist/export-preview.html` at `/export-preview.html` with these HTTP headers on that file alone.

```http
Content-Security-Policy: sandbox allow-scripts; frame-ancestors 'none'; form-action 'none'; base-uri 'none'
Referrer-Policy: no-referrer
X-Content-Type-Options: nosniff
```

Keep the page's embedded content policy and bundled script together. The browser verifies the script hash. The preview requires an opaque origin and a one-time connection to the editor. Reloading the tab clears that connection. Open **Preview in New Tab** again to see the latest edit. A host that cannot set response headers can still serve the editor, file downloads and ZIPs.

| To find | Read |
| --- | --- |
| Current state, verified work, open questions, and where to resume | [Project handoff](handoff.md) |
| Sam's journey, planned features, and delivery sequence | [Product story and plan](docs/product.md) |
| Typography, icons, theming, and first-screen brief | [Design guidelines](docs/design.md) |
| Contributor instructions and the push/release handoff procedure | [AGENTS.md](AGENTS.md) |

The project uses the [MIT license](LICENSE). The bundled Material 3 reference retains its [upstream license](skills/material-3/LICENSE).
