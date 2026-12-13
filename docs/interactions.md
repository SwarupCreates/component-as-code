# Interaction architecture

## Audit before INT-01A (b127341)

- types.ts defined optional state rule arrays in v1/v2. defaults.ts and the Cloud Stack, Lantern and Expressive CAC Logo Library factories supply literal rules. AnimatedCACLogo.tsx has its own compiled presentation data outside the editor.
- storage.ts normalized saved projects via motionMath.ts, inferring absent lists from Default, Hover and Selected and moving legacy entry/exit delays onto transitions and explicit reverse rules. Empty lists suppressed inference. Progress detection also inspected the base list.
- Playground.tsx added variants with inherited artwork or copied non-base overrides and empty rules, removed incoming rules on deletion and replaced a whole list from PrototypePanel.tsx. Only some changes used commitProjectChange and history.ts. Layer duplication and hierarchy edits rewrote the version. materializeSvg.ts reads layer timing and propagates motion to converted children.
- CanvasStage.tsx counts triggers. PropertiesPanel.tsx displays live outgoing rules. useStateMachine.ts drives Playground and PlaygroundPreviewAdapter from the base state. First matching non-none action wins per trigger, with key/button matching for bindings. Temporary hover/press can return to origin with the forward configuration. Explicit leave/up takes precedence. Change-to uses IDs, Back pops runtime history, play/pause toggles playback, open-link accepts HTTP(S) and after-delay uses its own timer.
- codegen.ts and codegenRuntime.ts serialize state metadata and emit a separate React machine. Engine adapters share those rules and property-independent transition settings, including layer timing, stagger and opacity. The authored engine and temporary export target are separate.

## Schema v3

The project owns one interactionGraph. Each state ID is a variant ID. Artwork, geometry, rich-text ranges, variable axes and sparse layer overrides stay on the existing document. The inheritance base, startingVariantId and the saved editing stateIndex have different jobs. Reordering nodes cannot change the playback start.

- connections is an ordered array of InteractionConnection records. The ID is unique within the project. sourceVariantId selects the originating state. Only change-to has a destinationStateId. Back, play-pause, open-link and none do not have graph endpoints beyond the source.
- Trigger, drag axis, key/gamepad binding, after-delay, URL and transition use StateInteraction fields. Order within a source gives first-match priority. None already disables execution. Keep stable IDs on edits. There is no implicit next node.
- TransitionConfig carries animation, direction, easing, Bézier or spring, duration, delay and layerTiming including independent opacity and forward/reverse child stagger. Quick, gentle, bouncy and custom timing apply across transforms, paint, vectors, trim and typography. An explicit reverse edge can use different timing. Compatible future shape and glyph interpolation must reuse this scheduling contract.
- target.kind currently accepts component only. Future discriminated cases can reference a layer ID, whole text, grapheme or word range and proximity radius with falloff, intensity, smoothing and return behavior. These need reference validation and runtime support before exposure.
- positions maps variant IDs to graph-space x/y. Migration places nodes 320 units apart at y=0 in document order. New nodes append to the right. Only positions persist. Viewport, selection and computed routing remain workspace concerns. Node moves must never write artwork transforms.

## Migration and commands

[interactionGraph.ts](../src/playground/interactionGraph.ts) accepts unversioned, v1 and v2 input. The existing delay migrator materializes inferred defaults only for missing lists, including legacy reverse delays. Explicit empty arrays stay empty. IDs are preserved. Inactive destination fields left by old action switches are dropped. V3 skips inference and rejects dual stores. Storage normalizes artwork separately. Loading validates in memory before any save. Invalid or future entries are omitted from the working list and retained in the raw collection, including on unrelated saves. A failed active ID cannot be overwritten by autosave. There is no recovery UI in this batch.

validateGraph reports structural errors for missing or duplicate IDs, bad start or endpoints, malformed positions, targets, triggers, actions or motion settings. Reachability is informational. Cycles, multiple incoming edges and disconnected drafts are legal. [Focused fixtures](../scripts/check-interactions.mjs) run with npm run check:interactions.

Use addConnection, updateConnection, removeConnection, replaceOutgoing, incoming, outgoing, destination, setStartingVariant, addVariant and deleteVariant. Submit the returned project through Playground commitProjectChange. The existing history snapshots include edges and positions. Delete removes incident edges and position atomically. Protect the inheritance base and require a new start before removing the current start. Deletion requires confirmation and removes incident connections.

The projectInteractions helper derives transient rule arrays for the inspector, Preview and compiler. Never persist those arrays. SVG conversion projects layer timing and writes the results back by connection ID. Drivers and export targets remain independent of graph edits. See [INT-01D playback](#int-01d-playback) for first-match dispatch, automatic cycles and interruption.

## INT-01B visual authoring

[PrototypeWorkspace](../src/playground/PrototypeWorkspace.tsx) replaces CanvasStage in Prototype. Design uses the Material variant selector and Add action in its HUD. The state strip is retired. Playback still uses Preview. The editing index, inheritance base and playback start remain separate. A filled Play symbol marks the starting node.

- Static nodes use memoized ComponentComposition with the current measured text layout and world bounds. This shares native path, nested group, SVG, paint, rich text and font rendering. No node mounts a playback machine. Dragging, panning and zooming leave the project reference stable until a move completes.
- Positions are node centers. moveVariant commits once on release. The camera is session-local and separate from Design. Drag the background to pan. Use wheel zoom, Fit all or Fit selected. A new variant starts near the source in a free slot. The camera refits on addition without rewriting existing positions.
- Pointer capture distinguishes node dragging from port dragging. An invalid drop or Escape cancels. A valid drop creates a canonical change-to edge with trigger none. This inactive edge survives save and undo. Select the arrow or Add interaction pill to configure the edge in PrototypePanel. Existing Back, open-link and play/pause actions stay in the inspector without arrows.
- SVG paths, arrows and labels share the node transform. See [connector routing](#connector-routing). Dense or manually overlapping layouts can require repositioning. Duplicate trigger diagnostics describe first-match priority. Branching and cycles follow the shared playback contract.
- Editing uses the existing document transaction and history stack. Names are validated and node deletion requires confirmation. INT-01C extends the original artwork-only duplication command as described below. Double-click or use Edit in Design for direct artwork editing.
- [Browser fixture](../scripts/check-prototype-browser.mjs) uses an isolated legacy project. It checks history, reload, static rendering, routing, touch controls, layout and compilation marks. Set CAC_QA_ROBOTO_FLEX_TTF for the local import check and CAC_QA_CAPTURE for screenshots. The measured editing sequence generated zero cac:compile marks. No new graph dependency or frame-rate claim.

## INT-01C duplication and defaults

The [graph commands](../src/playground/interactionGraph.ts) share the same visual copy path. Design Add creates artwork without rules. Prototype Duplicate also copies configured outgoing connections in authored order. The new state shares the existing layer and asset identities. Root and layer overrides are deep copies on the same inheritance base. A base clone inherits shared properties and explicitly copies local path geometry, which does not inherit. Placement searches near the source without moving existing nodes.

- Each copy gets a fresh ID and the new source. Explicit destinations stay intact except that a self-loop remains a self-loop on the clone. Incoming edges and other variants' reverse edges are untouched. Nothing creates an automatic original-to-clone edge. Back, open-link and play/pause remain destination-free. Inactive triggers and actions are skipped.
- Structured cloning keeps trigger parameters, target, transitions, curves, spring, delay, layer timing, opacity and stagger independent. Validation precedes publication. One document history step contains the variant, position and edges. Redo restores IDs. Engine changes, asset binaries and compiler work are outside this operation.
- For new interactions, search backward from the source in states array order. Use the first active rule of the closest configured earlier state. Ignore graph coordinates, drafts and disabled actions. Copy the trigger-specific options and timing once. A dragged endpoint always wins. Inspector Add uses the first other variant or self on a single-state project. New edges start with change-to, so an earlier Back or URL never displaces the destination.
- An optional schema v3 suggestedTrigger is allowed only with trigger none. Preview and export ignore it. Apply or explicitly choose a trigger to activate and clear the suggestion. Without a seed, a drawn edge suggests Click with Quick, while an explicit inspector Add keeps the existing Click and Quick behavior. No inference runs again on reload.
- [Interaction metadata](../src/playground/interactionMetadata.ts) supplies full and compact labels, descriptions and registry icons. Click uses ads_click, hover arrow_selector_tool, press touch_app, drag open_with, delay timer, key keyboard and bound gamepad sports_esports. Enter/leave use login/logout and down/up use directional arrows. None uses add. Actions use swap_horiz, arrow_back, open_in_new, play_pause and remove. No new trigger types.
- [Browser checks](../scripts/check-interaction-defaults-browser.mjs) cover the icon registry, copy independence, suggested trigger confirmation, history, project switching, themes and compilation marks. The [model fixture](../scripts/check-interactions.mjs) covers skip priority, non-destination actions, self-loops, migration and engine persistence. First-match playback continues in INT-01D.


## Connector routing

Visual fluidity and predictable direct manipulation take priority over mathematically optimal routing. R1 passed technical checks but failed visual acceptance because its orthogonal links distorted during movement and rerouted on release. R2 removes the search, obstacle measurements and separate drag geometry.

[PrototypeWorkspace](../src/playground/PrototypeWorkspace.tsx) passes live node centers and ordered edges to [one curve generator](../src/playground/connectorRouting.ts). Adjacent variants use cubic Béziers with symmetric handles. Links spanning intervening variants in document order use the original paired quadratic arch rotated with the pair. Self-links use the original loop. Order fixes the curve family during movement. Project anchors onto the 192 × 168 card and offset reciprocal lanes by pair order. Use the cubic midpoint or the quadratic join for the semantic pill. The open marker follows the final tangent. Preserve the transparent selection stroke.

Two linear passes over links, no persistent paths, no release-time optimization. Only positions enter history. Crossings, overlaps and partially hidden links remain possible, particularly for coincident cards, crowded lanes or reordered layouts. Run node scripts/check-routing-browser.mjs on port 4317 with CAC_QA_CAPTURE for [drag frames and checks](../scripts/routing-fixtures.mjs).

### Historical R1 measurements · retired orthogonal experiment

The following measurements apply only to the removed router. R2 uses focused gesture verification instead.

| Browser | Nodes / links | Initial | Moved | Median | Drag per step |
| --- | --- | ---: | ---: | ---: | ---: |
| Chromium | 5 / 8 | 1.1 | 1.2 | 0.5 | 11.2 |
| Chromium | 15 / 30 | 7.2 | 9.0 | 3.7 | 21.7 |
| Chromium | 30 / 60 | 9.6 | 12.4 | 7.2 | 26.9 |
| WebKit | 5 / 8 | 2 | 1 | 1 | 1.4 |
| WebKit | 15 / 30 | 4 | 3 | 3 | 3.9 |
| WebKit | 30 / 60 | 12 | 9 | 8 | 4.4 |

Both engines had zero stress fallbacks before and after moving the first node. Respectively 0, 5 and 12 nonincident paths changed. Simple geometry fixtures had zero coincident spans and 72 units minimum parallel separation where projected spans overlapped. Lantern and the dense 12-link board used no fallback. The deliberately enclosed source forced one fallback in four links and its pill remained selectable. Manual acceptance remains pending.

## INT-01D playback

### Audit and ownership

Before INT-01D both entry points already projected schema v3 connections and selected the saved start. Preview ran useStateMachine.ts while codegenRuntime.ts emitted a second controller. Their keyboard filters differed. Changing callback identities could restart Preview timers and gamepad polling. Pointer release outside the button and lost capture had no reliable completion path, and immediate After delay cycles could run indefinitely.

[Playground](../src/Playground.tsx) and Library adapt ordered graph rules through projectInteractions. [The shared hook](../src/playground/playback.ts) owns session state. The [compiler](../src/playground/codegenRuntime.ts) embeds this hook in self-contained TSX and strips marked type spans for JSX, using the same source extraction convention as native text. It emits ordered active rule data, stable IDs, transition specs and resolved per-layer channels. It omits graph coordinates, connectors and inactive suggestions. All engines consume the selected state and transition. No runtime download from CAC is needed.

A fresh session starts at startingVariantId, with legacy base fallback. Project identity, engine, start or Preview enablement changes reset the editor session. Selection in Design or Prototype has no effect. Export consumers may explicitly supply stateOverride or controlled selected. Only the latter uses the legacy Selected name convention. Overrides suspend dispatch. Every mount owns its history, timers, input state and transition sequence.

### Event contract

All supported rules target the component. V3 validation rejects layer targets. Resolve only current-source rules in canonical order, ignoring none actions and triggers. First eligible rule wins, including the first matching key, button or drag axis. The inspector warns about duplicate triggers and identical bindings. No double-click trigger or conditional branching is synthesized.

| Trigger | Lifecycle and priority |
| --- | --- |
| While hovering | Non-touch pointer entry or focus without a press. Takes precedence over Mouse enter. Leaving the root or blurring returns to the origin unless an explicit Mouse leave wins. Moving among descendants stays inside. |
| Mouse enter / leave | Root pointer boundary events, including touch pointer boundaries. These are directed actions without implicit reversal. Re-entry cancels pending delayed leave. |
| While pressing | Primary pointer down before Mouse down. Up, cancel, lost capture, window blur or release outside completes the press. Explicit Mouse up wins over implicit return. Cancelling nested hover and press can unwind to the hover origin. |
| Mouse down / up | Directed actions on a primary gesture. Explicit down or up consumes the associated pointer click. A new down cancels pending delayed up. |
| Click | Native click including keyboard activation. An ordinary temporary press returns first, allowing one Click from the restored source as in Pull-Cord Lantern. A handled drag or cancellation suppresses the pointer click. |
| Drag | Once per press after 16 CSS px, with the configured axis and 0.7 directional tolerance. No automatic return for the drag. |
| Key / gamepad | Keydown outside editable controls, case normalized for single characters, Space normalized. Keyboard repeats are allowed. Gamepad uses a rising button edge, at most one rule per frame, only when bound and available. Focused playback owns these inputs, otherwise the first mounted playback element in document order. |
| After delay | One timeout per active source, 800 ms default. Uses the trigger delay alone. A pending authored interaction takes priority when the timeout expires. Pause cancels scheduling and resume starts the full delay. |

Each new eligible event replaces any pending transition delay. Leaving before a temporary entry commits cancels it. Explicit reverse edges use their own forward settings. Implicit returns reuse the original transition with reverse timing. A committed change immediately changes which rules are eligible, independent of animation completion. Active property drivers retarget using their supported interpolation. Anime.js cancels superseded instances. No completion callback dispatches another edge. Reduced motion still respects trigger timing.

Change to resolves by ID. A same-state target is a no-op. Ordinary transitions push a maximum of 20 prior IDs. Back pops one without adding a new entry and does nothing when empty. This is independent of document history. Temporary returns do not push. Open link trims and permits HTTP(S) with noopener and noreferrer. Play/Pause toggles automatic scheduling, without freezing an in-flight tween. No separate Play or Pause actions exist.

Consecutive automatic delays below 16 ms stop on a repeated source or after 64 immediate dispatches. The console warning identifies source and edge. External activation or a longer delay clears the guard. User-driven cycles remain valid. Disablement and unmount clean up session refs, listeners, polling and timers. Explicit session changes also clear pending input and playback history.

### Focused verification

Run npm run check:playback with Vite on 127.0.0.1:4317, Chrome and Playwright WebKit. Set CAC_QA_CAPTURE for evidence. [The matrix](../scripts/check-playback.mjs) exercises a non-base start, branching, convergence, explicit and implicit returns, user and immediate cycles, duplicate priority, interruption and rendered opacity, pointer completion, keyboard, simulated gamepad, timer replacement, Back, link filtering and Play/Pause. It runs the original Lantern in reduced-motion Preview and builds real TSX and JSX ZIPs for each engine, then remounts TSX in a separate two-instance harness.

[The isolated lifecycle probe](../scripts/playback-lifecycle.mjs) counted four window subscriptions, two 100 ms timers and one gamepad frame while armed. Ten enable/disable cycles ended at zero. Switching sessions left only the new session’s three release/blur subscriptions, no old timers, frames or link calls. Unmount returned all counts to zero in both browsers. This measures hook resources, not total browser heap. Hardware gamepads and physical touch remain manual.

