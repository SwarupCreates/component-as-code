# Pull-Cord Lantern integration

## Status

Integrated into the public Component Library as its third entry, following CloudStack and Tilt Card. The original Lantern workspace remains untouched. The integration uses its approved interactive reference and artwork, adapted to the current CAC Library and Playground architecture.

## Library reference

`src/library/fixtures/LanternToggle.tsx` preserves the authored SVG, spring-return cord, light/dark toggle, optional Web Audio click feedback, and controlled `isDark` / `onDarkChange` API. `LanternLibraryPreview.tsx` provides independently controlled light/dark and sound settings. Hover alone does not toggle the appearance, and Lantern state does not follow CAC's global theme.

The Library registry describes the template as partially editable. Inspect & code creates a fresh `PullCordLantern` project through the existing template workflow; it does not open a source-code modal or modify existing saved projects.

## Editable Playground project

`createPullCordLanternProject` uses the existing `materializeSvg` conversion path and produces logical groups for filtered glow, pull-cord mechanism, housing, bulb, and stem illumination. Supported geometry is editable as native vector layers; unsupported blur filters and glow subtrees remain sanitized SVG fallback layers.

The Prototype graph has `Off`, `Lit`, `Pulling (Off)`, and `Pulling (Lit)` states. Pull/release uses the authored 15-unit cord travel and spring settings (stiffness 400, damping 25, mass 1); glow opacity transitions retain the 400 ms timing. Transitions refer to the materialized layer IDs.

## Capability limits

- The editable project supports native geometry, supported paints, component states, pull/release motion, and Off/Lit appearance changes.
- SVG blur filters and their glow subtrees are retained as SVG fallback layers rather than exposed as native effect controls.
- Web Audio feedback and the reference component's external `isDark` / `onDarkChange` callbacks are available in the interactive Library reference only. They are not represented in CAC's project model or generated exports.
- No new audio, effect, or callback system was added.

## Changed files

- `package.json`, `src/Library.tsx`, `src/styles.css`
- `src/library/registry.ts`
- `src/library/fixtures/LanternToggle.tsx`
- `src/library/fixtures/LanternLibraryPreview.tsx`
- `src/library/fixtures/lanternArtworkGraphic.ts`
- `src/library/templates/lanternTemplate.ts`
- `scripts/check-library.mjs`
- `scripts/check-lantern.mjs`
- `docs/improvements.md`, `handoff.md`

## Verification

Focused checks passed:

- `npm run build`
- `npm run check:library`
- `npm run check:lantern` — strict TSX, Framer Motion / Anime.js / CSS starter builds, SVG filter and gradient references, native/reference artwork comparison, reference interaction and sound behavior, reduced motion, responsive Library layout, and fresh project persistence after reload. WebKit and Chromium passed.
- `npm run check:vectors`
- `npm run check:exports`
- `git diff --check`

The full regression suite was intentionally not run. The build retains existing Framer Motion `"use client"` and large-chunk warnings.
