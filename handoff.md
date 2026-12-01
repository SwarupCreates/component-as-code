# Component as Code handoff

**Checkpoint:** 2026-12-01 (Kolkata) · `feature/firstcommit-v1.0` · functional full-screen playground, Material 3 dark theme, brand mark/favicon, SVG import & React code export.

**Resume here:** Open [http://127.0.0.1:4317/#playground](http://127.0.0.1:4317/#playground) (`Start-Component-as-Code.cmd` or `npm run dev`) to visually review the full-screen editor, Light/Dark/System theme switching, theme-aware favicon, Material Symbols & SVG import modals, Cartesian dragging, and exported TSX/JSX code.

## The story

Component as Code is a free, React-first playground for designers who want to build interactive animated components visually and extract production React code. Sam's reference journey places a vector icon on a rounded card, aligns layers with magnetic snapping guides, authors **Default**, **Hover**, and **Selected** states (with inherited base properties and explicit per-state overrides), previews live pointer/touch interactions, and exports self-contained TSX/JSX or a runnable starter ZIP.

## What exists and what works

| Area | State at this checkpoint |
| --- | --- |
| App shell, branding & theming | Hash router across Library, Playground, Contribute, and Buy me a coffee ([src/main.tsx](src/main.tsx)). Uses Swarup's custom brand logo ([src/reactComponents/brandLogo.tsx](src/reactComponents/brandLogo.tsx)) in the navbar and a theme-aware SVG favicon ([public/favicon.svg](public/favicon.svg)) that switches black/white with the browser's color scheme. Includes Material Design 3 Light/Dark/System theme roles ([src/theme.ts](src/theme.ts), [src/styles.css](src/styles.css)) with zero-FOUC bootstrap in [index.html](index.html). |
| Library | Six live CSS/markup component studies with category filters, search, interactive `<dialog>` previews, and a `Stack`/`Fan`/`Spread` hero demo ([src/Library.tsx](src/Library.tsx), [src/studies.tsx](src/studies.tsx), [src/art.css](src/art.css)). |
| Playground (full-screen editor) | Full-viewport (`100dvh`) three-pane editor with the large intro header and footer removed on `#playground` ([src/Playground.tsx](src/Playground.tsx), [src/editor.css](src/editor.css)). Supports click-to-edit file name (`Untitled` by default), adding shapes/icons/SVGs, toggling layer visibility, deleting/renaming/reordering layers, Cartesian `(x, y)` drag-and-drop (`+Y` up, `(0, 0)` center) with inverse root rotation/scale mapping and magnetic center/sibling snapping, corner handle resizing, and arrow-key nudging ([src/playground/CanvasStage.tsx](src/playground/CanvasStage.tsx), [src/playground/LayerPanel.tsx](src/playground/LayerPanel.tsx)). |
| Layer properties & state model | Base (`Default`) + per-state override inheritance (`Hover`, `Selected`, `+ Add state`) with `Edited` reset tags ([src/playground/types.ts](src/playground/types.ts), [src/playground/PropertiesPanel.tsx](src/playground/PropertiesPanel.tsx)). Each layer exposes Cartesian `X`/`Y`, `W`/`H`, `Rotation`, `Scale`, `Corner radius` (shapes), `Fill` + independent `Fill opacity`, `Stroke` + independent `Stroke opacity` + `Stroke thickness`, and `Preserve original SVG colors` for custom SVGs. |
| Material Symbols & SVG-to-React | Searchable Google Material Symbols modal querying official `.codepoints` + Iconify search and fetching vector SVGs from `fonts.gstatic.com` ([src/playground/IconsModal.tsx](src/playground/IconsModal.tsx), [src/playground/materialSymbols.ts](src/playground/materialSymbols.ts)). Browser-native `DOMParser` SVG-to-React converter preserving SVG structure (`svgoConfig: { plugins: [] }` style) with upload/paste modal ([src/playground/svgToReact.ts](src/playground/svgToReact.ts), [src/playground/SvgImportModal.tsx](src/playground/SvgImportModal.tsx)). |
| Code & ZIP export | **Export code** modal generating self-contained React `TSX` / `JSX`, standalone named-export SVG components, copy-to-clipboard, single-file download, and runnable Vite + React starter ZIP ([src/playground/codegen.ts](src/playground/codegen.ts), [src/playground/ExportModal.tsx](src/playground/ExportModal.tsx), [src/playground/zip.ts](src/playground/zip.ts)). |
| Community | Contribute PR guide and `Buy me a coffee` gated on HTTPS `VITE_SUPPORT_URL` ([src/Community.tsx](src/Community.tsx)). |

**Changes in this checkpoint.** Wired `ExportModal` and `SvgImportModal` into [src/Playground.tsx](src/Playground.tsx), [src/playground/LayerPanel.tsx](src/playground/LayerPanel.tsx), [src/playground/CanvasStage.tsx](src/playground/CanvasStage.tsx), [src/playground/PropertiesPanel.tsx](src/playground/PropertiesPanel.tsx), and [src/editor.css](src/editor.css); added recursive `SvgNode` rendering with optional original-color preservation; fixed strict recursive return types in [src/playground/SvgImportModal.tsx](src/playground/SvgImportModal.tsx); updated `handoff.md`.

**Verification.**
- `npm run build` (`tsc --noEmit && vite build`): passed after code edits (`50` modules transformed; `dist/assets/index-CrP6vtV0.js` `309.31 kB`, `dist/assets/index-DmW9yciF.css` `41.48 kB`).
- Export validation (`typescript.createProgram` with `strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`, `jsx: ReactJSX`): `0` diagnostics across generated `Untitled.tsx`, `Component2ndCard.tsx`, `ClassComponent.tsx`, and SVGR-style `BrandMark.tsx`; JSX transpilation passed with `0` diagnostics; React 19 `renderToString` executed exported `Untitled` and `Component2ndCard` cleanly across `Default`, `Hover`, and `Selected` states; ZIP archive emitted valid `PK` headers.
- Browser/SSR checks: `dist/favicon.svg` verified with `#000000` light / `#ffffff` `@media (prefers-color-scheme: dark)` strokes; `Brand` confirmed rendering `brandLogo.tsx`.
- **Unverified / pending:** Interactive browser visual review (pointer dragging, resize handles, modals, light/dark toggle, and browser tab favicon rendering) could not be automated because the IDE webview browser reported no connected browser window; verify in Chrome on localhost. Note: an unused draft module [src/playground/exportCode.ts](src/playground/exportCode.ts) from commit `903e377` remains in the tree alongside active [src/playground/codegen.ts](src/playground/codegen.ts).

## Design decisions to carry forward

- Keep Google Sans Flex (`slnt 0`, `wdth 100`, `ROND 0`) and Material Symbols Outlined with smooth hover/focus `FILL` transitions, plus inline SVG glyphs for core editor controls so subsetted fonts never render fallback text.
- Use `--md-sys-color-*` Material 3 semantic roles for Light/Dark/System UI surfaces while keeping component colors and the `#eeede7` artboard backdrop independent of editor theme.
- Keep SVG-to-React conversion client-side via `DOMParser` (preserving structure like `svgoConfig: { plugins: [] }`) instead of bundling Babel/`@svgr/core` in the browser.

## Next actions

1. Visually review `#playground`, `#library`, `#contribute`, and `#coffee` on `http://127.0.0.1:4317/` in both Light and Dark themes.
2. Decide on local-first project saving (`localStorage` / `.json` export), spring/Bézier transition graph editing (**Animate** mode), and cleaning up unused `src/playground/exportCode.ts`.

## Continuing in another chat

Open [the repository](https://github.com/SwarupCreates/component-as-code) on `feature/firstcommit-v1.0` and read [AGENTS.md](AGENTS.md) before editing. For every push or release, refresh `handoff.md` against the outgoing commit and verify the remote tree afterward.
