# CAC overnight manual acceptance

## v0.2.0-nightly.11 · REL-06 replacement candidate

Owner authorized staging on feature/firstcommit-v1.0 only. The editor is unchanged from Nightly.10. The release uses checksum correction e9e03cc, mobile code 200011 and the same signing identities. Local digest fixtures, actionlint, version and ordering checks passed. Prior push validation passed the new negative tests. The corrected verifier also accepted all three original clean inputs and locally signed both APKs with pinned verification.

Require both push workflows green on the new SHA, signed emulator upgrade and unsigned iPad checks before tagging. Stage with scripts/stage-release.mjs --dispatch, then stop at fresh sign-mobile approval in windows-nightly. Verify protected signing, all downloads, OTA signatures and Pages after separate approval. Public Stable 0.1.0 and Nightly.9 remain unchanged. Never retry or replace the Nightly.10 tag. Full physical acceptance remains open.

## REL-06 · Nightly.10 publication blocked

Protected [run 51826297515](https://github.com/SwarupCreates/component-as-code/actions/runs/51826297515) on tag v0.2.0-nightly.10 at 464f911dfebcb3062f88f98005b49a68be363573 passed validation and Windows packaging. The approved sign-mobile job stopped before Android signing. GNU sha256sum recorded ./app-universal-release-unsigned.apk but the verifier required a bare filename. Both protected secret names are present. No key rotation or secret changes are needed for this failure. Publication, Windows OTA signing, public verification and Pages deployment did not run. Never move this tag or publish its staged assets manually.

The correction accepts only the expected filename or exactly one ./ prefix, with one record and the same mandatory SHA-256. Negative tests rejected wrong names, paths, extra records and altered bytes. Local verification of the original [mobile build](https://github.com/SwarupCreates/component-as-code/actions/runs/51824876898) confirmed clean metadata, both APK architectures and version code 200010, pinned Android signer, v2/v3 signatures and alignment, plus the unsigned iPad arm64 bundle. Both staged Windows checksums matched. No remote signing success is implied.

Live discovery found Nightly.9 on Windows, Android ARM64, Android x86_64 and iPadOS. Stable returned v0.1.0 on Windows and no compatible tablet release. Public Pages still serves Nightly.9 from 1c4b01b and Stable v0.1.0 from 7c75a31. A new validated tag and fresh protected review are required. Historical candidate instructions below do not authorize a Nightly.10 retry.


## Nightly.10 release gate

Confirm both push checks match the tag, inspect mobile signatures, version codes, clean source, emulator upgrade and simulator mount. Require protected review for mobile and Windows. Verify all public files before Pages and confirm Stable stays Latest. Physical iPad renewal, Android ARM64, Pencil, fonts and native round trips are outstanding. Follow docs/distribution.md and docs/mobile-architecture.md.

## Nightly.8 - GEO-01 local verification

[Focused fixture](../scripts/check-corners.mjs) with the server on port 4317. Run ui, surfaces, compare, perf, spring or all. Chromium and WebKit passed:

- 240/260/280/300/320/375 px, anchored popovers, unchanged slider and parent dimensions, hover locator, Escape, multi-selection, pointer drag cancellation, single-step Undo, Redo and persisted individual edits.
- Design, Prototype, live Preview, opaque-origin harness and a disposable Library fixture. Captures compare sharp and rounded stars, triangles, polygons, custom contours, asymmetric corners, smoothing and three stroke placements.
- All six generated ZIP builds with TSX strict checks. Twelve browser runs verified intermediate paths, interruption, reversal, reduced motion and backdrop path correspondence. Additional TSX bouncy spring runs covered all three engines in both browsers. Separate fixtures covered stroke alignment including text, advanced effects and backdrop regressions. Not an exhaustive timing, nested transform or gradient combination matrix.
- Finite paths at 0/25/50/60/75/100% with excessive radii, count changes, tiny edges and preserved cubic and smooth anchors. No exhaustive proof for arbitrary near-degenerate artwork.
- Production, dual Pages build, updates, 27 shapes, vectors, exports, Windows packaging and disposable WebView2 passed including asymmetric editing, smoothing, outer stroke, Preview, export and relaunch. Existing bundle warnings and concurrent Vite socket warnings remained nonfatal.
- Entry JS 1042.95 to 1052.60 kB, gzip 328.66 to 331.94 kB. CSS gzip 23.05 to 23.30 kB. Warm 2500-iteration star path generation averaged 0.0095 ms sharp and 0.0824 ms rounded in Node. This measures geometry generation only.

Manual acceptance pending. Try mixed rectangle corners, an inner star node, a closed Pen shape beside a curve and radius zero. Check hover and keyboard focus while zoomed, compare 0/60/100% smoothing, test all stroke sides and blur, reverse a variant transition and compare exported output. Prior manual reviews stay open.

## Nightly.7 · DES-STROKE-01 technical verification

- Passed TypeScript, production, both Pages channels, exports, updates, 27 shapes, vectors, neutral artwork and disposable WebView2 (Windows x64 NSIS build, outer mask, offline symbols, Preview, export and relaunch). Existing chunk size, module directives and a concurrent Vite socket warning did not fail builds.
- [Alignment fixture](../scripts/check-stroke-alignment.mjs) with the dev server on 4317. Run with ui, surfaces or no argument for all Starters with CAC_QA_ROBOTO_FLEX_TTF set to a licensed reference. Chromium and WebKit passed keyboard, 240/260/280/300/320/375 px, mixed edits, history, reload, overrides, duplication and no routine compilation. Design, Prototype, Preview, isolated harness and injected Library entry passed. Native path, trim, gradient and advanced effects surface checks passed. Older fixtures now wait for startup and generated code and add states from Design.
- Six ZIP builds and twelve runtimes passed. Rendered rounded rectangle left edges at x=30/25/20 for Inner/Center/Outer with the same 10 px thickness. Intermediate samples were 6–7 px and final 1 px (2 partially covered pixels for centered). Captures include translucent fill, a transparent gradient star, nested rotation and shadow, open glyph counters through Roboto Flex 550–900 and a compound Bézier hole. Checked cache reuse and standalone strict TSX including individual text and shape samples.
- Production entry 1,038.30 → 1,042.95 kB, gzip 327.03 → 328.66 kB. One 30-frame CSS Starter translation sample with extra mask and glyph passes disabled/enabled measured mean frame intervals of 5.57/5.56 ms Chromium and 15.47/15.60 ms WebKit. Timing is scheduler-sensitive and does not measure GPU cost or a full-scene performance ceiling.

Manual acceptance pending. Try thin and wide strokes on a rounded box, star and hole. Compare text counters and wrapping with your own fonts. Check mixed selection, variants, undo and reload. Verify trims, rotated groups and shadows in Preview and exported code. Confirm open paths show no alignment selector. Keep previous acceptance open.

## Nightly.6 · Technical review

Nightly.5 [live publication evidence](distribution.md) passed. No installed update, restart or manual acceptance assumed.

- [Effects](../scripts/check-advanced-effects.mjs) in Chromium and WebKit at 240/260/280/300/320/375 px. Add and type icon centers within half a pixel, four options, viewport placement, unchanged row position and parent height, collapsed section, keyboard selection, Escape, outside click, reorder and history passed. X, Y, stroke thickness and shadow icons remained centered. Inspector flow and layer-effects UI fixtures passed including reduced motion, persistence and Preview. A concurrent Vite reload interrupted an intermediate menu run. The final isolated run passed.
- [Neutral artwork](../scripts/check-neutral-artwork.mjs) passed rectangle creation, resize, open and closed Pen paths, computed paint and reload. [Selection](../scripts/check-layer-effects.mjs) mode selection passed shapes, nested rotated layers, groups, text, paths and multi-selection across light, dark and custom boards at 80%, 100% and 125%. Text sizing and both Preview surfaces passed. Local before/after captures reviewed.
- Passed production TypeScript, both Pages editors, exports, updates, NSIS and disposable WebView2 including offline 86-symbol checks, isolation, saved data and relaunch. Existing Vite chunk and module directive warnings remain. Focused verification only.

Manual review pending. Try adding each effect, dismissing the picker, expanding, dragging and undoing. Draw and reopen closed and open artwork, check existing files retain paint, inspect selection contrast on multiple boards and resize at different zooms. Confirm the signed release and live channels after protected approval.

## REL-04-R1 + UI-ICON-01 · Nightly.5 candidate

Nightly.4 five remote jobs succeeded. Both fresh live browsers showed Nightly.4, Latest release 0.1.0 and no web selector. See [distribution](distribution.md). REL-04 manual acceptance did not pass.

Passed production and two Pages builds, check:updates, check:exports, release guard tests and NSIS. A first archived build under node_modules missed the icon catalog and compiled JSX incorrectly. The builder now stages separately, copies the locked catalog and checks both applications. [Browser switching](../scripts/check-web-channels.mjs) passed on compiled builds in Chromium and WebKit including forced save failure, independent edits on both tracks, persistence across root visits and return, validated installer fixtures and off-site fallback. Real Stable download resolution passed in both. Nightly.5 public download awaits publication. Nightly safe reload and preservation tests passed. Nightly entry gzip 326.78 kB vs 325.58 kB, Stable 319.13 kB loaded separately. Vite chunk and directive warnings remain.

All 86 symbols passed in both browser Settings fixtures and offline WebView2 with a disposable profile. Native promotion absent. Offline startup, isolation, export, Preview, saved layers, relaunch and reduced motion passed. The [inspector fixture](../scripts/check-advanced-effects.mjs) verified five field-to-icon mappings and centering within 1 px at 240, 260, 280, 300, 320 and 375 px in both browsers. Reviewed screenshots of stroke, shadow, Settings and card.

After protected release, verify all eight files and signatures, live root and both channel manifests, fresh default, explicit channel persistence, separate projects and fonts, active installer links, reload safety and native isolation. User acceptance pending.

## REL-04 · Nightly.4 candidate

Nightly.3 [public evidence](distribution.md) passed. The previous standalone Pages workflow was disabled on GitHub. Stable Latest and Pages both reported 0.1.0 before dispatch. Local actionlint, release ordering and draft rejection passed. Real Nightly.3 downloads passed the new file and stale-release checks. Production and Pages builds passed. Pages main JS increased from 1033.95 to 1034.34 kB (gzip 325.44 to 325.58 kB). Existing Vite directive and chunk warnings remain. No runtime benchmark.

Chromium and WebKit passed Settings and update fixtures, including 83 icons, plus the Pages-base deployment prompt, dismissal, save-error blocking, saved edit, preferences and IndexedDB preservation. Update tests, export checks, Windows NSIS build and disposable WebView2 checks passed. No installation. Verify public files, live version.json, Settings, update notice and Nightly opt-in after approval. Manual user checks remain pending.

## DES-EFX-02A-R1 · Nightly.3 technical evidence

- Reproduced sharp overlap and bloom with a blue triangle behind an 18% pink triangle, 3 px stroke and 36 px background blur. Before/after captures reviewed locally. The rear edge now softens only inside the foreground path.
- [Shape fixture](../scripts/check-backdrop.mjs) passed in Chromium and Windows Playwright WebKit. Rectangle, ellipse and triangle over checkerboard, text and colors. At blur 0/8/32, tile contrast fell from 255 to 221 to 0 in Chromium and 255 to 217 to 0 in WebKit. At blur 32, transparent/35%/opaque cyan gave seam red 128/83/0 and 127/83/0 respectively. Outside, stroke and later foreground probes stayed unchanged.
- Initial Chromium CSS TSX export cached a stale mask. Deferring filter attachment through layout corrected it. All six [advanced Starters](../scripts/check-advanced-effects.mjs) passed in both browsers with red 91/89 inside versus 0 outside. Existing layer-effects exports also passed 12 runs including reversal. Design, Prototype, Preview, isolated harness and Library fixtures passed. Surface checks establish integration, pixel evidence comes from Design and Starter runs.
- Both browsers passed independent expansion, switching, cancellation, pointer and keyboard ordering, visibility, undo/redo and reload plus inspector flow at 240/260/280/300/320/375 px, reduced motion and one scroll owner. Chromium simulated touch edge scrolling and pen reorder passed. No physical device or Safari claim.

Manual review pending. Check triangles and opaque fill, expand two effects, change type, edit shadow color and offsets, drag across rows, cancel, reorder with arrows, undo, reload and compare Preview with export. Review on device Safari. Keep installed OTA acceptance separate.

## Nightly.2 · Manual OTA pending

Live discovery passed in the signed-update-capable Nightly.1 Windows executable with a fresh profile. Stable listed 0.1.0 without offering a downgrade. Nightly listed 0.2.0-nightly.2, Update now and two notification dots. No application update was started. On the installed Nightly.1 application check download progress, installation, restart, version, projects, fonts, preferences, channel and cleared notifications. Record actual results separately. WebKit backdrop compatibility is high priority for DES-EFX-02B.

## DES-EFX-02A · Technical checks for 0.2.0-nightly.2

- Prior manual passes remain DES-EFX-01 10/10 and 7R.4M-A5 4/4. UX-INSPECTOR-01, REL-03 installation and advanced effects manual reviews are open.
- Run node scripts/check-advanced-effects.mjs with no arguments for six extracted Starter builds, ui for editing and surfaces for renderer integration. CAC_QA_CAPTURE optionally records screenshots. Chromium and WebKit loaded all three React adapters in TSX and JSX. Reversal restored exact numeric settings. Incompatible type and order switched discretely. The older check-layer-effects.mjs matrix passed all 12 combinations, live interruption, reduced motion, mixed selection, variants, persistence and zero editor compilation.
- Chromium and WebKit rendered clipped red inner shadows, nested text and path effects and soft outer edges. In each Chromium Starter the black side of the glass seam sampled red 88 versus 0 outside. WebKit returned 0 at both points even with CSS support, a documented capability limit. Host stripe contrast stayed 138 in both browsers. Inspected screenshots in light, dark and custom themes. The Library test substitutes a disposable curated entry in the test page. Prototype, Preview, opaque export harness and Library all contained the expected backdrop and seven filter stages.
- At 240, 260, 280, 300, 320 and 375 px both browsers passed the single-scroll and accordion checks. Parallel builds initially starved WebKit sampling. Serial runs with full transition measurements passed. The inspector test covers append, type change, duplicate, reorder, visibility, removal, Undo and reload.
- Local Vite production main chunk grew from 1024.32 to 1028.81 kB (gzip 322.55 to 323.51). Lazy ExportModal grew from 129.51 to 131.50 kB (gzip 39.39 to 40.10). CSS TSX legacy fixture grew from 51,455 to 53,163 bytes. Median structured clone plus cold compile across 100 fresh project copies after warm-up was 0.90 ms before and 1.05 ms after on this machine. Indicative only, no GPU throughput claim.

### Manual review

1. Open a saved shadow project and verify the original paint order. Add, switch, duplicate, move, hide and remove slots on one layer and on a mixed selection. Undo, redo and reload.
2. Inspect inner shadows on glyphs and transparent artwork, then rotate and blur a nested group. Check selection handles and sharp surrounding content.
3. Place a translucent filled native shape above contrasting artwork. In Windows verify the artwork softens while the grid and selection remain sharp. Review the WebKit limitation.
4. Change variants and reverse mid-motion. Compare reduced motion and an exported component. Verify compact settings at narrow widths.
5. Only after publication, use Nightly.1 with Nightly selected to check discovery, download, verified restart, Nightly.2 version and preservation of projects, fonts and preferences.

## REL-03 · Published, manual review pending

[v0.2.0-nightly.1](https://github.com/SwarupCreates/component-as-code/releases/tag/v0.2.0-nightly.1) published as a prerelease from e63f7a47458fc0073412f154a8e9381b97996a12. [Protected workflow](https://github.com/SwarupCreates/component-as-code/actions/runs/50481923604) passed validation, package and publish. All eight public downloads, binary checksums, clean revision and updater signatures verified. Stable Latest and public Pages remain v0.1.0. Manual Nightly installation and inspector review pending. Stop before DES-EFX-02A.

Check the [one-time installation](distribution.md), retained projects and fonts, appearance, Nightly persistence across restart, no equal-version notification and no Stable downgrade. Verify genuine OTA separately when a newer build ships.

## REL-03 · Candidate verification

Production, exports, interactions, update selection and persistence, Chromium/WebKit Settings, x64 NSIS build, Rust guard and retry tests passed. Published v0.1.0 manifest and installer passed signature and tamper checks. After detecting a stale alpha.5 alias, used the checksum-matched v0.1.0 EXE for offline disposable WebView2 migration. Project digest, font ID, dark preference and graph matched Nightly. No installation. Inspector manual review remains open. After approval verify signed Nightly assets, Stable Latest, opt-in, next build discovery, installation and restart separately.

## UX-INSPECTOR-01 manual review pending

- [ ] At a narrow inspector width, expand several sections and scroll to Effects. Check that the page and drawing board stay put.
- [ ] Add two shadows. Rapidly toggle, edit and remove one. Check that subsequent rows slide into place without overlap.
- [ ] Use Tab, Space and Enter to toggle sections, then try reduced motion. Confirm hidden fields leave the tab order.
- [ ] Open Fill, gradient settings, the font browser and variable axes. Check the floating panels and their independent scroll behavior.

## DES-EFX-01 manual acceptance

User reported **10/10 PASS** on 2026-12-18. Effect-type switching belongs to DES-EFX-02A.

## Accepted baselines and A5 review

User-confirmed REL-02 genuine OTA 10/10, UX-LOAD-01-R3 Material 3 dimensional fidelity 7/7 and 7R.4M-A4 manual acceptance **8/8 PASS** on 2026-12-17 for A4.

1. Variable weight and width.
2. Selected-range typography animation.
3. Typography with rotation, scale and position.
4. Quick, Gentle, Bounce and custom Bézier.
5. Interruption and reversal.
6. Multiline wrapping and sizing modes.
7. TSX and JSX across three engines.
8. Missing-font diagnostics and reduced motion.

### 7R.4M-A5 manual acceptance

User reported **4/4 PASS** on 2026-12-18 for generated starter comparison, reversal and reduced motion, offline font recovery, and web-font delivery and engine switching.

[Technical evidence](text-motion.md#a5-generated-applications) is separate from manual acceptance.

## Earlier checkpoints

7R.3B passed the user's 26 checks. The user also confirmed the physical iPad rotation is no longer reproducible. The original rotation cause remains unconfirmed. New milestones below remain pending manual acceptance even when automated checks pass.

## ENG-01 project animation engine

The user manually accepted ENG-01 with **33/33 passed**.

| Area | Passed |
| --- | ---: |
| Project creation and engine selection | 5/5 |
| Design and Prototype | 5/5 |
| Animation Preview | 5/5 |
| Engine conversion | 6/6 |
| Code export | 6/6 |
| General regression | 6/6 |

## UI-QA-R4 interface and export

User manual acceptance passed **31/31**.

- [x] Search and clear Library, inspect card artwork and interactions, and open Inspect & code.
- [x] Review Export filename, language, syntax, line numbers, Find, source and ZIP actions, local-font inclusion, narrow layouts, themes and Playground Preview.

## UI-QA-R5 export target and polish

- [ ] **PENDING** Switch all three Export targets while in JSX and with an active search. Confirm generation feedback, retained search, and unchanged saved engine and Playground Preview.
- [ ] **PENDING** Review the filename, React and language marks, match navigation and ZIP/source output in light, dark and custom themes, including on touch.

## UI-QA-R5B inspector sliders and gradient stops

Review the reconciled icon, left editable value and right-edge track. Visual acceptance is pending. The separate precision layout fixture flagged the pre-existing W and H fields at 240 px in Chromium. See the [handoff](../handoff.md#ui-qa-r5b-r1-compact-inspector-controls) for evidence.

- [ ] **PENDING** Review all six inline rows and the compact Direction selector. Drag radius, opacity and trim with mouse, physical touch and pen. Cancel a gesture, check Shift and Alt, and confirm one Undo/Redo step. Clear an overridden numeric value and press Enter to restore inheritance.
- [ ] **PENDING** Inspect both trim directions and a negative offset in Design and Preview. Type a decimal stroke thickness above 24 px and reload to confirm the exact value.
- [ ] **PENDING** Review linear Fill and radial Stroke stops with both percentages at 100% in light, dark and custom themes. Check full HEX, Copy and Remove at 240 px and 375 px.

## 7R.4-0 deployment updates

- [ ] **PENDING** Open the app before publishing an update. Return to the tab after the new manifest is available and check that the notice appears without reloading.
- [ ] **PENDING** Choose Later, continue editing and confirm that the same update stays dismissed for the tab session.
- [ ] **PENDING** On a fresh tab with an update available, choose Save and reload. Confirm the current route, project, preferences and imported fonts survive.
- [ ] **PENDING** In an isolated browser profile with a blocked workspace write, confirm reload stays blocked and the current edits remain available.

## INT-01A graph migration

- [ ] **PENDING** Open a copy of an older project. Compare artwork, rich text, hover return, interaction order and layer timing before and after reload.
- [ ] **PENDING** Add and edit a rule, remove a connected non-base variant, undo and redo, then compare Preview and export. Confirm the saved driver stays selected.

## INT-01B visual Prototype and inspector

- [ ] **PENDING** Inspect icon spacing, decimal editing and the right track edge at 240–375 px. Edit a secondary vector and check base geometry, undo and reload.
- [ ] **PENDING** Duplicate, rename and move variants. Set playback start independently, fit all, then double-click or tap Edit in Design. Check artwork and viewport on return.
- [ ] **PENDING** Cancel a connector, create one and configure its trigger, destination and layer timing. Verify Preview, remove it, undo and reload.
- [ ] **PENDING** Review dense graphs, phone and tablet layouts, light/dark/custom themes, physical iPad touch and pen. The 240 px W/H precision issue remains on the 7R.5 list.

## INT-01C duplication, defaults and iconography

- [ ] **PENDING** Compare Click, Hover, Press, Drag, keyboard and gamepad symbols at multiple zoom levels in light, dark and custom themes.
- [ ] **PENDING** Duplicate a connected variant. Check appearance, self-loops, links, other actions and timing. Edit the copy and verify the original. Undo, redo and reopen.
- [ ] **PENDING** With an empty intermediate variant, draw a new connector. Check the earlier Bouncy suggestion and chosen destination, verify inactivity, then apply Hover and check Preview.

## 7R.4A typography metrics

- [ ] **PENDING** Switch Line height between Auto, Pixels, and Percent in Type settings. Edit the compact field and check that the line rhythm changes while geometry scale stays put.
- [ ] **PENDING** Check positive and negative tracking in pixels and as a percentage of font size. Reset, undo, redo, and reload.
- [ ] **PENDING** Check Left, Center, Right and Justify on wrapped Latin/RTL paragraphs. Check the current Variable panel and compact controls in light, dark and custom themes at narrow widths.

## 7R.4B text drag placement

- [ ] **PENDING** Draw a text frame at 100% and zoomed sizes. Confirm the editing frame and committed layer match the drag in authored units.
- [ ] **PENDING** Enter a nested rotated and reflected group, drag a text frame along its local axes, and confirm the frame follows those axes and stays under the group.
- [ ] **PENDING** Leave an empty draft and verify it adds no layer. Undo and redo a completed placement once.
- [ ] **PENDING** Resize a scaled fixed text frame inside a transformed group. Confirm the opposite corner stays anchored and the font size and scale stay constant. Undo and redo once.
- [ ] **PENDING** Set top, middle and bottom alignment. Compare the Design text and inline caret with Playground Preview and a generated preview. With overflowing text, confirm the first line stays at the top.

- [ ] **PENDING** Click with T for Auto width. Type and remove multilingual lines and change font, axes, size and spacing. Confirm the editor grows from the placement point and the committed frame retains its center during reflow.
- [ ] **PENDING** Resize an Auto width frame horizontally to establish Auto height. Confirm the opposite horizontal edge holds and the paragraph height follows wrapping. Switch to Fixed size and verify two-axis resizing.
- [ ] **PENDING** Set a solid Fill, copy HEX, adjust Fill opacity independently of Layer opacity, then override and reset each property in another state.
- [ ] **PENDING** Compare Fill and Details across inline editing, thumbnails, Playground and Standalone Preview, including text that uses local fonts.
- [ ] **PENDING** Inspect the official Format Align indicators at narrow widths with mouse, keyboard and touch. Check that the Position section still uses object-alignment icons.

## UI-QA-R3 Library previews

- The user confirmed six Library checks passed. Remaining 7R.4 and UI-QA-R3 manual checks carry forward to 7R.5. 7R.3B manual acceptance passed 26/26.
- [ ] **PENDING** Review Cloud Stack collapsed and expanded, Tilt Card hover and selection, and the Lantern in both states at desktop and narrow widths. Interactions should keep preview scale stable.
- [ ] **PENDING** Press and release the Lantern, verify its cord returns, toggle sound separately, and confirm Inspect & code still opens an editable copy.
- [ ] **PENDING** Repeat rotated/nested caret and mixed-script editing on the physical device. Native pen and OS IME acceptance remain pending.

## 7R.4M-A rich text

- [ ] **PENDING** Style separate characters and words within one layer. Check mixed values, reset, insertion, deletion, undo/redo and reload. Move between Fonts, Type settings and Fill without losing the selected range.
- [ ] **PENDING** Compare mixed-script and variable lettering in Design, Playground Preview and Standalone Preview. Check text selection on touch and composition with an OS-level IME.
- [x] A5 comparison and interruption review accepted as part of the user-reported 4/4 above.
- [ ] **PENDING** In Playground, author a different verified axis on each letter of one CAC layer in Hover and Pressed. Check Default isolation, range and whole-layer Reset, rapid reversal, and the difference between Auto width, Auto height and Fixed size. The export check for state typography belongs to A4.

## INT-01C-R2 · pending manual review

R1 passed technical checks and failed visual acceptance. Review the restored curves.

- Open Pull-Cord Lantern in Prototype and Fit all. Follow all six directions including both Click links between Off and Lit. Check chevrons at several zoom levels and in dark mode.
- Add a third link, select each pill and line, edit one trigger and delete that connection. Check its siblings and undo. Drag from a port and cancel with Escape.
- Drag Lit above, below and across Pulling (Off). Check for continuous curves and attached pills without a release jump. Undo, redo and reload. Occasional overlap is acceptable. Check touch and hybrid devices.

## INT-01D · technical checks passed, manual acceptance pending

- Set a non-base start, select another variant, run Preview, reopen, switch projects and reload. Verify the saved start and artwork.
- Branch on Click, Hover and key input. Add competing Click rules, check the priority warning, test an explicit reverse and interrupt an animation halfway.
- Hold, release, cancel and rapidly toggle the original Lantern. Check release outside, keyboard focus, touch and physical gamepad input.
- Check delayed transitions, pause/resume, a cycle, Back with empty history and safe links. Close Preview during a delay and confirm no late action.
- Compare all three engines with a generated Starter. Check reduced motion and two independent instances. Keep prior reviews, physical devices and the 240 px W/H precision-field issue open.

## Alpha.2 preliminary manual acceptance · 10/10 passed

User-confirmed on 2026-12-15. APP-01A remains accepted 59/59.

1. Installation and launch passed.
2. Floating Personalize opens the modal.
3. Theme and Settings tabs work.
4. Settings reports the installed version.
5. The redundant Application information heading is absent.
6. Theme customization works.
7. Check for updates keeps CAC responsive.
8. Changelog and release notes are accessible.
9. Web Settings omits native update controls.
10. Offline startup works.

## APP-01C and APP-01D · genuine OTA accepted

User confirmed a successful GitHub-hosted OTA installation from the corrected local 0.1.0-alpha.2.1 installer to the signed 0.1.0-alpha.4 prerelease. Installed executable also reports alpha.4. Original alpha.2 discovery failed on the 12-second timeout. Preserve APP-01A 59/59 and preliminary alpha.2 10/10. No separate scores were reported for individual OTA steps.

## Alpha.5 · accepted 20/20

User confirmed direct signed alpha.4 → alpha.5 OTA without recovery, installed and latest 0.1.0-alpha.5, Settings showing Up to date and notification cleared. APP-OTA-R1, UX-SETTINGS-01-R1 and REL-01 accepted for verified scope. No additional project, font or physical-device results inferred.

## REL-02 · manual OTA accepted 10/10

User confirmed successful alpha.5 → v0.1.0 OTA acceptance, 10/10. R3 visual verification uses simulated byte callbacks separately. Retain physical-device and 7R.5 regression reviews.

Historical test checklist for future releases

- The [local storage rehearsal](distribution.md) passed. The user will perform live OTA acceptance in the existing alpha.2 installation after release verification. Preserve valuable work and use a disposable test project with a shape, vector path, text with an imported font, two variants, a connection, manually positioned nodes, CSS engine and nondefault theme. Record version, project, font identity and preferences after reopening.
- The [alpha.4 prerelease](https://github.com/SwarupCreates/component-as-code/releases/tag/v0.1.0-alpha.4) is published and signatures verified. If Settings shows Update service unreachable, retry Check for updates on a different reliable connection if available. APP-OTA-R1 is local only and cannot change the installed timeout. If it persists, stop and record the error. A listed version alone does not prove authenticated discovery. Do not manually install for this test. Capture the automatic alpha.4 offer, both dots, desktop action and Settings versions. Dismiss the banner and verify the dots and action persist. Restart and confirm the session dismissal resets.
- Capture actual transferred bytes and progress, save, install from CAC and observe automatic relaunch. Verify installed version and identity, preserved project and assets, cleared indicators and terminated old processes. Keep failure experiments isolated from the public channel. No automatic rollback is assumed.

## APP-01A · accepted 59/59 on 2026-12-15

See the [accepted breakdown](distribution.md). Retain the original checklist for future runs. Physical touch and pen remain open.

- Verify SHA-256 against [distribution](distribution.md) and review unsigned publisher warnings. Install the per-user setup on a disposable Windows account. Check shortcuts, launch without Vite, close, relaunch and uninstall. Preserve existing app data.
- Inspect the native title bar, logo landing, Library cards and board choreography at 100%, 125% and 150% scaling. Drag, resize, maximize and restore. Repeat rapid maximize, minimize, restore and close and confirm the process exits in Task Manager. Try real touch, pen and Windows reduced motion.
- Create a disposable design, import SVG and licensed local fonts through the OS chooser, connect variants and Preview. Reopen offline. Confirm a separate browser project stays untouched.
- Check the external browser destination, clipboard paste, source and ZIP save/cancel paths and local font bytes. Test missing WebView2 bootstrap separately. Keep upgrade and portability testing open for APP-01C.

## UX-LOAD-01-R2 · pending manual acceptance

- Check the logo landing into the Library hero, controls and cards. Search and interact with all three previews without replay.
- Enter Playground directly and from Library. Review board, workbar, panel, tool and artwork order on desktop and phone. Interrupt with input and rapid navigation. Check the camera, handles and text editing.
- Switch saved files and confirm only the composition springs in. Verify a blank file, slow fonts, reduced motion and system preference changes on real devices. Browser evidence is in C:/workspace/r2-evidence.zip.

## UX-LOAD-01 · pending manual acceptance

- Review R1 complementary gaps across wraparound and near completion. Check logo transfer during resize, navbar stagger and the successful full ring before source reveal.
- Cold-start Library and Playground in light, dark and custom themes. Inspect the mark, morph loop, contrast and reduced-motion alternative.
- Edit a file, quickly select two others, reopen the active one and test failed storage. Check artwork, fonts, engine and graph. Double-submit creation and confirm conversion undo/redo.
- Export uncached TSX, switch engines rapidly, switch formats and return to cached output. Check keyboard search, clipboard, source filename and ZIP contents. Confirm a single ZIP with licensed fonts.
- Review phone widths, keyboard focus and real touch devices. Verify ordinary editing stays immediate. Keep the prior 240 px W/H precision-field issue for 7R.5.
