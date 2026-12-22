# Project animation engines

## GEO-01 - Compatible corner motion

The compiler and Preview resolve the same cubic endpoints. Framer Motion and Anime.js animate compatible path commands. Anime.js restores the exact authored endpoint on completion and bypasses spring easing on immediate transitions. CSS exports embed CornerSvg when needed. A Web Animations clock samples the existing CSS timing and delay, including sampled spring curves. It interpolates matching path coordinates and trim contours from the last visible frame with bounded progress. This avoids relying on CSS d transitions in WebKit. No new library is required. Engine spring behavior differs. Intermediate curves are coordinate blends, not an exact re-solve of every radius at every frame. Incompatible paths keep discrete fallback. Cache generation 6.

## DES-STROKE-01 · Aligned paint

| Target | Vector and glyph rendering | Runtime check |
| --- | --- | --- |
| Framer Motion TSX / JSX | Motion path pen with shared masks and glyph overlay | Chromium and WebKit |
| Anime.js TSX / JSX | Anime path pen with shared masks and glyph overlay | Chromium and WebKit |
| CSS TSX / JSX | Visible SVG use inherits timing directly for aligned untrimmed strokes, avoiding WebKit transitions in defs | Chromium and WebKit |

Glyph outlines follow the layer CSS timing adapter. Alignment is discrete. Width, opacity and color retain their existing transition channels. Changing sides can change the intermediate pen footprint. See [known limits](vector-architecture.md). Generated code embeds the needed renderer with no editor imports. Compiler cache generation 5.

## Layer effects export

DES-EFX-02A uses one exported filter renderer for Framer Motion, Anime.js and CSS in TSX and JSX. Cache generation 4 retains on-demand compilation. All six targets share compatible ID/type timing, neutral radius or opacity for insertion and removal, and discrete destination stacks for changed types or reordered shared IDs. Interruption resumes from the last sampled frame. CSS and effect channels use sampled spring timing. No velocity-equivalence guarantee. Generated sibling wrappers mirror the editor. Background sampling has [mask and group limits](effects.md).

The compiler emits [LayerEffects](../src/playground/LayerEffects.tsx) only for visible layers with authored effect slots in at least one variant. It strips the annotated TypeScript spans for JSX and embeds resolved variant lists and overflow allowances. The same renderer wraps live artwork, including nested groups and text. Shape exports with effects take the vector path so the shadow follows actual coverage. Artwork with no effect list emits no effects runtime. Imported SVG filters stay inside their original artwork.

| Driver | TSX starter | JSX starter | Effect playback |
| --- | --- | --- | --- |
| Framer Motion | Chromium + WebKit pass | Chromium + WebKit pass | Animated |
| Anime.js | Chromium + WebKit pass | Chromium + WebKit pass | Animated |
| CSS | Chromium + WebKit pass | Chromium + WebKit pass | Animated |

[DES-EFX-01 fixture](../scripts/check-layer-effects.mjs) builds extracted ZIPs using the workspace dependency cache. All 12 runs sampled changing offsets, blur and spread, reversed before settling and checked final offset, spread and color. Tests also check strict TSX and CSS dependency isolation. CSS exports use React, native SVG and the browser timing API. Effects share the CSS timing channel including delay, stagger, custom easing and sampled springs. Driver transform physics can differ. See [composition and fallback rules](vector-architecture.md#layer-and-group-effects).

## Canonical document and authoring

`ComponentProject` is the versioned editable document. Schema v3 retains the layer tree, shared geometry, appearance, typography and rich-text runs, state IDs and sparse overrides, interactions, timing, and asset references. `motionEngine` is the project's driver. The v1/v2 migration reader retains authored values and validates the engine at load. A missing or unrecognized engine uses Framer Motion. Generated code, dependency manifests and ZIP files are derived outputs.

New component chooses Framer Motion, Anime.js or CSS before creating a project. My Files contains Change animation engine. The confirmation describes the applicable fallbacks and export omissions, then changes only the current project's engine in one undoable transaction. Cancel preserves the active driver. Existing authored paths, text, interactions, timing and font references survive conversion.

## Runtime and compiler routing

Design and thumbnails render through the shared native canvas. The Playground state machine owns interaction dispatch and transition timing. The Preview driver registry binds the selected engine to the existing Framer, Anime.js or CSS renderer. React mounts just that driver, with the Anime.js package loaded on first Anime Preview. Switching drivers unmounts the old renderer. Anime.js pauses its active tweens during cleanup, Motion uses component lifetime, and CSS transitions follow DOM lifetime. CAC's interface spring animations continue to use Motion independently.

Opening Export loads the compiler module. The selected project, resolved frame snapshots, format and compiler version determine the result. `compileProject` caches by immutable snapshot identity, engine, TSX/JSX and compiler version and loaded motion-face signature. Layer, state, engine, referenced asset or measured frame changes produce a new snapshot, and the cache releases old entries with their snapshot. Reopening an unchanged code view reuses its result. SVG-only source display generates its own module. Export and isolated Preview can explicitly request a component compilation from that view. Local asset binaries remain content-addressed and are fetched at the time of ZIP or Preview creation, so a cached source result does not cache license or availability decisions.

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
| Generated state typography | TSX/JSX verified | TSX/JSX verified | TSX/JSX verified |
| Current interaction model | Shared triggers and actions | Shared triggers and actions | Shared triggers and actions |

The common trigger model covers click, drag, hover, press, pointer enter/leave, down/up, key/gamepad and delayed actions. The capability summary lives in `engines.ts`. The text compiler adds per-face diagnostics.

A4 emits [resolved text frames](text-motion.md#a4-compiler-contract) alongside geometry. The graph and playback hook choose the active state. The generated layer timing helper reads the existing forward/reverse motion specification, including inherited stagger, delay, duration, preset spring or custom Bézier. The text root and its spans share one transition string per layer. As in Preview, every driver uses browser transitions for font variation settings, metrics and color. This lets interrupted text retarget from computed values. Reduced motion and non-Smart-Animate changes bypass interpolation.

Framer Motion drives transforms with its transition model. Anime.js retains its own easing and cancellation lifecycle. CSS uses browser transforms. Typography uses the existing sampled spring linear() curve, so native driver velocity and settling can differ. CSS output adds no animation dependency. [A5](text-motion.md#a5-generated-applications) verified all six installed starters in Chromium and WebKit. Sparse transitions inherit the named spring parameters during normalization. Explicit parameters win. Web-font compilation includes binary-verified axes referenced only by variant ranges. The signed desktop updater and native capabilities have no role in these exports. See [focused verification](../scripts/check-animated-typography.mjs). The capability matrix expresses observed support for currently authored cases. It does not promise parity for future graph triggers or arbitrary path topology.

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
