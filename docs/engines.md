# Project animation engines

## Canonical document and authoring

`ComponentProject` is the versioned editable document. Schema v3 retains the layer tree, shared geometry, appearance, typography and rich-text runs, state IDs and sparse overrides, interactions, timing, and asset references. `motionEngine` is the project's driver. The v1/v2 migration reader retains authored values and validates the engine at load. A missing or unrecognized engine uses Framer Motion. Generated code, dependency manifests and ZIP files are derived outputs.

New component chooses Framer Motion, Anime.js or CSS before creating a project. My Files contains Change animation engine. The confirmation describes the applicable fallbacks and export omissions, then changes only the current project's engine in one undoable transaction. Cancel preserves the active driver. Existing authored paths, text, interactions, timing and font references survive conversion.

## Runtime and compiler routing

Design and thumbnails render through the shared native canvas. The Playground state machine owns interaction dispatch and transition timing. The Preview driver registry binds the selected engine to the existing Framer, Anime.js or CSS renderer. React mounts just that driver, with the Anime.js package loaded on first Anime Preview. Switching drivers unmounts the old renderer. Anime.js pauses its active tweens during cleanup, Motion uses component lifetime, and CSS transitions follow DOM lifetime. CAC's interface spring animations continue to use Motion independently.

Opening Export loads the compiler module. The selected project, resolved frame snapshots, format and compiler version determine the result. `compileProject` caches by immutable snapshot identity, engine, TSX/JSX and compiler version. Layer, state, engine, referenced asset or measured frame changes produce a new snapshot, and the cache releases old entries with their snapshot. Reopening an unchanged code view reuses its result. SVG-only source display generates its own module. Export and isolated Preview can explicitly request a component compilation from that view. Local asset binaries remain content-addressed and are fetched at the time of ZIP or Preview creation, so a cached source result does not cache license or availability decisions.

The compiler uses the existing single-engine lowering, declares the driver dependency for Starter ZIPs, and attaches capability diagnostics. Playground Preview is the public playback surface. The isolated page remains an internal export-verification harness with the original HTTP sandbox, CSP, opaque origin, checked message channel, compiler, and font asset validation. Its sealed loader bundles supported runtimes for offline test execution. Export no longer ships its former launcher.

The export-only chunk includes Prism's TSX and JSX grammars. The viewer tokenizes cached source and renders React text nodes. A separate literal search on source offsets works across token boundaries. Display markup, the gutter, focus, search and theme selection are independent of compilation, copy and file packaging.

UI-QA-R5 adds a temporary Export engine target that starts with the project's saved engine each time Export opens. The selector supplies the effective compiler/cache key without editing the canonical project or its Preview driver. Changing target keeps the language and search query, paints a pending state before generating or retrieving the artifact, then enables the source and ZIP actions together. A newer request supersedes queued work. SVG component source is engine-independent, and the selected target still governs its companion React Starter ZIP.

## Capabilities

| Feature | Framer Motion | Anime.js | CSS |
| --- | --- | --- | --- |
| State transitions, Bézier, per-layer timing and stagger | Verified | Verified | Verified |
| Spring timing | Native, verified | Native, verified | Sampled CSS curve |
| Compatible vector morph | Verified | Verified | Discrete geometry switch |
| Stroke reveal, shared native typography and existing text animation | Verified | Verified | Verified |
| Variable-font interpolation and rich-text state overrides in Playground | Focused A3 verification | Implemented, A3-specific raster parity pending | Implemented, A3-specific raster parity pending |
| State typography in Standalone Preview and generated code | Shared-style fallback until A4 | Shared-style fallback until A4 | Shared-style fallback until A4 |
| Current interaction model | Shared triggers and actions | Shared triggers and actions | Shared triggers and actions |

The common trigger model covers click, drag, hover, press, pointer enter/leave, down/up, key/gamepad and delayed actions. Preview state typography diagnostics and export omissions are centralized in `engines.ts`. The capability matrix expresses observed support for currently authored cases. It does not promise parity for future graph triggers or arbitrary path topology.

## Pre-change trace

Chrome on the A3 development checkout reported zero `cac:compile` entries during text editing and Playground Preview. Opening the unchanged Framer Motion export twice produced two TSX compilations at 2.50 ms and 0.30 ms. This single small project demonstrates the invocation pattern. It does not establish a canvas or large-project CPU bottleneck.

The editable engine selection previously appeared in Prototype and Export. Both wrote the same project field. Ordinary editing already generated code only when the Export dialog mounted. The repeated generation addressed here was reopening an unchanged dialog and reselecting formats. A3's main production asset was 1,082,147 bytes raw and approximately 334.97 kB gzip.

## ENG-01 production trace

The focused Chromium and WebKit fixture observed zero compilations during both ordinary editing and live Preview. It opened unchanged Export twice and observed one CSS TSX compilation. Selecting JSX created a second compilation, and renaming the project before opening TSX again created a third. The three CSS timings were 1.80, 0.30 and 0.30 ms in Chromium, and 3, 3 and 1 ms in WebKit. These are individual fixture measurements on different engine and build conditions than the baseline, so they establish counts and invalidation without establishing a compiler speedup.

The main production script is 958,469 bytes raw, down 123,678 bytes from A3. The separate export compiler chunk is 90,119 bytes raw and the Anime.js chunk is 120,357 bytes raw. Vite reported approximately 297.05, 25.34 and 42.80 kB gzip for those three chunks. The browser fixture observed Anime.js loading on Anime Preview and absent during Framer Preview. The standalone HTML remains 743,049 bytes raw. Residency still depends on which features the user opens.

The [v3 graph](interactions.md) supplies ordered rules and an explicit start to Preview and on-demand compilation for all drivers. The [shared playback hook](interactions.md#int-01d-playback) is embedded at compile time for both React formats. It requires no editor service or hosted runtime. GSAP and a separate Three.js 3D contract remain future work.

## EXPORT-03 multiple target frameworks

Angular is the planned second output target. CAC itself remains React and TypeScript. One canonical component document feeds a framework-independent animation intent, an engine execution adapter, a framework-specific emitter, packaging, dependency resolution and diagnostics. Target framework, project engine and output format are separate inputs. Preserve React TSX, JSX and Starter ZIP. Plan standalone Angular components with TypeScript classes, HTML templates, styles, inputs, outputs, lifecycle-aware playback and cleanup, and a dependency-correct Angular Starter ZIP.

| Target | Framer Motion | Anime.js | CSS |
| --- | --- | --- | --- |
| React | Existing | Existing | Existing |
| Angular | React-specific API requires a distinct adapter | Initial research candidate | Initial research candidate |

Show unsupported combinations and alternatives without changing the project engine. Load only requested framework and engine compiler modules where practical. Extend the existing cache key with target framework and keep source emission and packages on demand. Avoid bundling Angular's application runtime into ordinary CAC editing. Verify emitted dependencies, bundle size and latency during implementation. Preserve room for Vue, Svelte and vanilla JavaScript.

## INT-01D driver verification

The graph chooses the destination and the shared transition before interpolation. Framer Motion retargets compatible motion values. Lazy Anime.js effects cancel replaced JSAnimation instances and start from current DOM values. CSS uses browser transitions with sampled linear() spring timing. CSS approximates the curve without reproducing physical velocity. Instant, reduced-motion and incompatible topology paths may switch discretely. Scene entrances can restart. Timing, stagger, reverse channels, clamping and geometry compatibility remain in the existing property renderers. No new animated typography export support.

Chromium and WebKit exercised Preview and six independently built React Starter ZIPs. Normal-motion Preview and TSX showed an intermediate opacity and settled on the expected destination after reversal. JSX ran reduced motion. The unmodified Lantern ran reduced-motion Preview for each engine. Separate export checks covered static local variable fonts, native geometry, paint, trim and strict TypeScript. This is representative parity, not exhaustive overshoot testing of every property or engine.

The isolated engine fixture measured three requested CSS compilations across cache and edit checks, 3.6/0.5/0.3 ms in Chromium and 5/0/1 ms in WebKit at browser timer resolution. Routine graph work and Preview recorded zero compilation marks. See [execution fixtures](../scripts/check-playback.mjs).
