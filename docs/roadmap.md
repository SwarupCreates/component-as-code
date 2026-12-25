# Approved delivery roadmap

## Current priority · REL-06 acceptance

Complete protected cross-platform verification and physical tablet acceptance before ordinary development. Preserve GEO-01 corner geometry, advanced topology morphing, progressive blur, advanced Text Motion, per-letter and per-word interactions, cursor-proximity variable typography, interactive depth-of-field, Angular export, macOS distribution, cloud persistence and collaboration. Resume only with explicit approval.

Nightly.9 supersedes Nightly.8 for coordinated sideload testing. Full Android and iPad acceptance remains open.


## Priority override · APP-02A/B, APP-03A and REL-05

Pause feature work including GEO follow-ups. Nightly.7 verified. Nightly.8 tagged at 9eae2c9 with signed Android ARM64 and x86_64 candidates and an unsigned iPad IPA. Personal provisioning and physical iPad launch passed on temporary f993259 only. Simulator mount passed and the user reported normal operation in the offline smoke check. Hold publication pending a corrected candidate and functional checks. Progressive blur, advanced Text Motion and GEO follow-ups remain deferred. See [mobile architecture](mobile-architecture.md). Resume ordinary development only on explicit request.

## REL-04 · Coordinated distribution

Nightly.4 shipped the Windows-to-Pages gate. REL-04 manual acceptance did not pass. Nightly.5 shipped web channel isolation, the WEB-DL-01 card and UI-ICON-01. Nightly.6 covers DES-EFX-02A-R2, DES-STYLE-01 and UI-CANVAS-01. Nightly.7 targets DES-STROKE-01. Nightly.8 targets GEO-01 rounding and smoothing. Keep progressive blur, differing-topology work and advanced Text Motion separate. Keep manual reviews open.

## REL-03

Mandatory protected Nightly distribution starts with 0.2.0-nightly.1 after UX-INSPECTOR-01 technical verification. Inspector manual review remains pending. DES-EFX-02A shipped in 0.2.0-nightly.2. Manual OTA and effects acceptance remain pending. DES-EFX-02A-R1 corrects [uniform blur](effects.md) and inspector ordering for Nightly.3. Confirm on device Safari during manual review. Progressive blur is deferred until after the coordinated distribution and geometry checkpoints. Keep public v0.1.0 and main independent.

## Execution order

1. 7R.4M-A3 state typography, technically complete.
2. ENG-01 project engines and on-demand compilation. Technically complete and manually accepted 33/33.
3. UI-QA-R4 Library and Export refinement and durable project context. Technically complete and manually accepted 31/31.
4. UI-QA-R5 export-only engine selection and modal polish. See [verification and review status](../handoff.md).
   - UI-QA-R5B follows with shared Material 3 inspector sliders, stroke trim controls and responsive gradient rows.
5. INT-01A canonical directed interaction graph and migration. [Technically verified](interactions.md), manual review pending.
6. INT-01B visual Prototype workspace. [Technically verified](interactions.md#int-01b-visual-authoring), manual review pending.
7. INT-01C intelligent variant duplication and interaction defaults. [Technically verified](interactions.md#int-01c-duplication-and-defaults), with [INT-01C-R2 fluid curves](interactions.md#connector-routing) replacing visually rejected R1 routing. R2 manual review pending.
8. INT-01D [graph playback and export verification](interactions.md#int-01d-playback). Technically verified, manual acceptance pending.
   - UX-LOAD-01 and R1 shared progress geometry and branded startup technically verified after INT-01D. Manual review pending.
   - UX-LOAD-01-R2 [interface entrances](design.md#interface-entrances) technically verified. Manual acceptance pending.
9. [Windows distribution](distribution.md) · APP-01A accepted 59/59 and alpha.2 preliminary 10/10. Alpha.3 tagged but unpublished. Signed alpha.4 verified. Original alpha.2 timed out. User completed genuine OTA from corrected alpha.2.1 to alpha.4.
   - APP-OTA-R1, UX-SETTINGS-01-R1 and REL-01 accepted for verified scope. Alpha.5 passed 20/20 with direct OTA from alpha.4.
   - REL-02 [v0.1.0](distribution.md) published as Latest. Direct alpha.5 discovery verified. User accepted OTA 10/10. UX-LOAD-01-R3 accepted 7/7.
10. 7R.4M-A4 accepted 8/8 and [7R.4M-A5](text-motion.md#a5-generated-applications) accepted 4/4. [DES-EFX-01](effects.md) accepted 10/10. UX-INSPECTOR-01 technically verified, [manual acceptance pending](overnight-review.md).
    - DES-EFX-02A ordered effects and accordion switching technically checked. [Background sampling limits](effects.md) apply.
    - DES-EFX-02B adds progressive layer and background blur.
11. 7R.4M-B state-triggered Text Motion presets.
12. [Independent text interactions](text-motion.md#approved-region-interactions--future-work)
    - 7R.4M-C1 word, grapheme and selected-range targets.
    - 7R.4M-C2 Flex Ripple and configurable proximity targeting.
    - 7R.4M-C3 depth-of-field typography and combined focus effects.
13. 7R.4M-D cross-engine export verification for supported generated interactions.
14. 7R.5 comprehensive regression, including WOFF2 metadata compatibility and deferred manual acceptance.
15. WEB-01 Home and Components experience.
16. Responsive layout, advanced geometry, production and multi-framework exports, performance, portability, cloud and the community registry in dependency order.

An earlier homepage foundation requires separate authorization. Milestones after INT-01D are approved and planned unless marked exploratory. Technical and manual acceptance are pending for those milestones.

## INT-01 directed interaction graph

INT-01A evolves the existing canonical state model into a directed graph. Preserve stable variant IDs and visual overrides, migrate every existing interaction, and store an explicit starting variant. Support multiple incoming and outgoing edges, bidirectional connections, branching and loops in the model. Bounded execution and cancellation belong to INT-01D. Connections carry triggers, transition timing and a component target with room for future layer or text targets. Keep room for conditional actions and sequencing. The graph editor and runtime operate on the same project.

INT-01B gives Prototype a dedicated canvas of actually rendered variants, with the established Material visual language and Figma's interactive component prototyping workflow as a reference. Design edits one variant with a compact selector. The Design selector and Prototype node actions replace the bottom state pane. Fit the starting variant initially, support variant duplication and free arrangement, show the starting variant, and provide independent graph pan, zoom and Fit all. Place handles on each variant, support dragging directional connections, show interactive midpoint Add interaction pills and configured summaries, and expose an inspector for the selected node or connection. Double-click a node to edit it in Design. Store graph positions independently of authored component geometry. Preview remains the interactive playback surface.

INT-01C copies applicable rules when cloning a variant. Preserve trigger, preset and timing parameters, allocate independent interaction IDs and validate destination references. A new interaction can suggest settings from the preceding configured variant or the nearest earlier configured variant. Use the standard default when no earlier rule applies. Never overwrite an authored interaction or keep a live link to a copied configuration. Copied parameters and explicitly connected destinations remain independent.

INT-01D verifies migrations, branching, loops, forward and reverse timing, interruption, accessibility and graph/runtime agreement with existing projects.

## 7R.4M-C interaction scopes

Use two ordinary authored variants as interpolation endpoints. A connection can target an entire text layer, an individual grapheme or shaping-compatible segment, an individual word, or a proximity radius. For example, hovering “Let's go” can interpolate the whole phrase from Weight 200 to 900, or apply just to the hovered character or word. A proximity interaction is strongest at the pointer and fades smoothly with distance, preserving the authored rest value outside the radius.

Expose radius, falloff, intensity, response smoothing and return controls when applicable. Interpolate supported authored differences including compatible arbitrary verified axes, size and Fill. Keep native shaping, accessibility and multiline layout intact. Anchor hit testing independently of instantaneous glyph widths so changing advances do not create feedback loops. Restore the resting state smoothly on pointer leave and keep transient values out of saved projects and history. Retain Flex Ripple and the existing Text Motion presets and lifecycle plan.

## WEB-01 Home and Components

Add a dedicated Home route. Proposed primary navigation is Home, Components, Playground, Contribute and About. The responsive bento layout includes an animated hero, Start Creating and Explore Components actions, visual design and editing/cursor demos, graph prototyping, Smart Animate, expressive typography, design-to-code and a community showcase. Add a collaboration demonstration after real shared editing ships. Use CAC-authored and exported demonstrations where practical, and present only implemented capabilities as available.

Show how Google Fonts, Framer Motion, Anime.js, CSS, React and Material Symbols contribute through short interactive demos. Add Angular once its export genuinely ships. Use authorized official assets without partnership claims. Support viewport-center activation, scroll, hover and direct interaction where appropriate. Pause offscreen motion and honor reduced-motion and touch behavior.

Components preserves Library browsing, the existing 4:3 cards, adaptive artwork scaling, live interactions and Inspect & Code. Add prominent search and Open in Playground where editable source exists. Category, engine, interaction and contributor filtering follow as metadata becomes available.

## Subsequent workstreams

- **LAY-01.** Responsive Auto Layout with horizontal and vertical flow, padding, gap, flexible dimensions, min/max constraints, alignment, content-driven layout and export-compatible sizing.
- **GEO-01–04.** Rounded polygons and stars, variable-topology morphs, arbitrary native path and SVG morphs, and geometry/export verification. Pathfinder and Boolean operations remain on the roadmap.
- **EXPORT-02.** Production reusable React components with configurable props, editable text and colors, configurable dimensions, event callbacks, accessible semantics, keyboard behavior, reduced motion and clean dependency declarations.
- **EXPORT-03.** Approved planning for [multi-framework output](engines.md#export-03-multiple-target-frameworks), with Angular as the second target. Depends on the engine and graph contracts, and follows stability of the shared animation intent and output packaging.
- **PERF-01.** Measure large projects and use lazy engines, incremental compilation, cached geometry, selective React updates, viewport culling, and workers where profiling justifies them. Add dependency-aware regression gates.
- **DATA-01.** Portable editable CAC packages with validated schema, asset manifests, authorized inclusion, import, recovery and protection against browser-storage loss.
- **CLOUD-01.** Preserve the [cloud architecture proposals](cloud.md). Establish durable persistence, permissions and conflict resolution before shared projects, real collaborative editing and multi-user presence.
- **REG-01.** Share the editable component specification between the Library and Playground. A contribution carries author and version metadata, asset and license manifests, Playground import and engine-aware exports.
- **Engine expansion.** GSAP is a future playback/compiler adapter. Three.js needs a separate 3D rendering, geometry and interaction contract before implementation.
