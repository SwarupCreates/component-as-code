# Working on Component as Code

## REL-06 release boundary

Use the coordinated process in docs/distribution.md. Both push workflows must pass at the same SHA. Run node scripts/stage-release.mjs first, then use --dispatch once for an authorized release. No manual attachment, tag reuse or replacement. Require protected Android signing, protected Windows publication, independent public asset verification and then Pages. No credentials on push builds. Keep personal Apple provisioning local. Keep mobile update discovery separate from Windows installation and verify both ABIs, tablet startup, channel filtering and persistent data.

## Mobile packaging

Keep one offline editor, isolate Windows commands and use [tablet checks](docs/mobile-architecture.md). Verify Android release startup on an emulator because shrinking can break reflective Jackson initialization. Keep Apple signing local. Android signing is local for testing or restricted to the approved release environment. Never publish personal Apple profiles or promote unsigned mobile artifacts. Preserve pending Windows approvals.

## Artwork strokes

Derive rounded geometry from original vertices, preserve the editing nodes and keep inspector markers outside artwork. Use scripts/check-corners.mjs for geometry changes. Keep alignment on layer props. Reuse the canonical closed path and fill rule in the shared paint pass. Keep open paths centered, legacy geometry intact and glyphs editable. Preserve authored bounds independently of ink and filter overflow. Check rendered pixels with scripts/check-stroke-alignment.mjs after alignment changes.

## Mandatory Nightly distribution

REL-04 requires coordinated distribution after every major verified milestone. Build Pages and Windows from one validated SHA. Publish through protected approval, verify the public Windows downloads and both OTA signatures, then deploy that run's Pages artifact and check live version, channel, revision and build ID. Include Nightly on the primary website. Desktop Nightly stays opt-in. Never deploy from a push alone, superseded release or failed publication. Retry failed jobs on the original run.

After each major technically verified feature checkpoint, document evidence and outstanding manual review, synchronize the next stable target's increasing X.Y.Z-nightly.N version, refresh handoff last and commit and push the reviewed feature branch. Require green CI, tag the exact validated revision once and dispatch the existing Windows workflow on feature/firstcommit-v1.0. Review clean artifacts and obtain protected approval before signing and publishing a prerelease with Latest disabled. Verify published signatures, checksums and discovery. Stop for build, relevant test, integrity or critical security failures. Batch minor CSS work. Never auto-merge to main or promote CI artifacts. Stable requires separate manual approval. Follow [distribution](docs/distribution.md).

Keep one canonical project document. Its engine drives authored Preview and defaults the export target. A temporary Export selection changes only generated output. Preserve shared Design rendering, capability diagnostics and original authored data during conversion. Use [the engine architecture](docs/engines.md) and [approved roadmap](docs/roadmap.md) for runtime and milestone scope.

Read [handoff.md](handoff.md) first when starting or resuming work. Check the current branch and working tree, including untracked files, before editing. The handoff describes the last reviewed snapshot. Later edits in the checkout may already advance it.

Use this file and the handoff as the shared entry point for Codex and Antigravity. Follow the handoff's links to the active caller and its dependencies. Search for call sites before creating a helper or replacing an implementation. Inspect only files relevant to the current task to conserve tokens; read [the Material 3 references](skills/material-3/SKILL.md) only when changing UI tokens or components. Make one independently reviewable change at a time, run `npm run build`, `npm run check:exports`, and `npm run check:browser` as applicable, and record checks actually run.

Read [the product plan](docs/product.md) for scope, [the design guidelines](docs/design.md) for interface decisions, [the improvement backlog](docs/improvements.md) for active sprint tasks, [the desktop roadmap](docs/desktop.md) for the independent **CAC Desktop** workstream, and [the working rules](docs/rules.md) alongside this file for UI, motion, and safety conventions. Use TypeScript, preserve the existing CAC brand mark, preserve the HTTP sandbox isolation in `vite.config.ts` and `src/preview/` for standalone export previews, and keep any approved desktop wrapper/dependencies isolated behind platform adapters without affecting browser builds or GitHub Pages compatibility. Keep workflow rules here, enduring decisions in the relevant product or design guide, and checkpoint-specific status in the handoff.

Keep schema v3 connections in the [interaction graph](docs/interactions.md). Derive state rules only for compatibility. Submit graph edits through document history and preserve unreadable saved entries. Render static variants in Prototype, keep camera changes transient and commit graph moves once per gesture. Keep secondary path edits local to their variant. Share playback.ts between Preview and generated React. Keep generated type spans removable for JSX and run npm run check:playback when changing dispatch or lifecycle semantics.

## Handoff for every push and release

1. As the final documentation edit before **every push**, refresh the root `handoff.md` against the actual outgoing changes. This includes documentation-only pushes and fixes on feature branches. Include the handoff in the commits being pushed.
2. Record the branch and scope, what changed, which features work, the checks actually run and their results, known issues or unverified areas, and the next action. Preserve the product story and current design decisions so the file can travel on its own. Link evidence such as a test, design file, or issue when available.
3. For a release, record the intended version, what users can do in that version, and its verification results **before tagging**. Tag the commit that contains the handoff. If the release is made from an existing push, ensure the target commit already contains the handoff for that version.
4. After publishing, verify the remote branch or tag points to the intended commit and that its tree contains the updated `handoff.md`. Report publication success only after that check. A failed check or push belongs in the working handoff until resolved.

Use the commits for detailed history. Keep `handoff.md` short enough to paste into a fresh chat.

## Agent recovery

For a planned handoff, resume from the documented checkpoint. After an interruption, reconcile the handoff with the branch, working tree and verification evidence before editing. Preserve partial changes and evidence, then update the handoff after each completed sub-batch.

## Documentation closeout

After each implementation assignment, update `handoff.md`, affected architecture and roadmap status, and `docs/decisions.md` for new decisions. Record checks actually run, preserve unresolved manual reviews and refresh the portable `CHATGPT-CONTEXT.md` snapshot. If work is interrupted, record the exact unfinished checkpoint and its available evidence.

## Desktop engineering

Use the same React editor and schema in every shell. Keep native logic in src-tauri and launch scripts. Preserve the application identifier and HTTPS WebView origin across upgrades. Keep native capabilities explicit and minimal. Never enable the HTTP-only generated-code harness on the native origin. Maintain Cargo.lock and package-lock.json, keep build products ignored and verify the real release binary with a disposable profile. Follow [distribution](docs/distribution.md) for build and test commands.

Keep package.json authoritative for SemVer. Follow [version policy](docs/versioning.md) and the [release checklist](docs/release-process.md). Validate both pinned workflows with actionlint after Actions changes and record remote results separately. Run npm run check:updates and node scripts/check-settings-browser.mjs for release UI changes. Verify signed assets using the Windows test in docs/distribution.md. Keep the updater key outside the checkout. Restrict signing to authorized local verification and the protected windows-release environment. Preserve the approved public key and separate updater trust from Authenticode. Record live upgrade evidence separately from simulations and two-binary profile rehearsals. Require full SemVer comparison and verified restart before claiming OTA acceptance.

## Loading feedback

Use [shared Material 3 Expressive indicators](src/components/MaterialProgress.tsx) and [operation lifecycles](src/components/useOperation.ts). Prefer contextual feedback. Report determinate progress only from measured work. Never fabricate percentages. Start work immediately, overlap the single 1,000 ms major presentation with processing, bypass it on failure or cancellation and guard stale results. Keep ordinary editing, autosave and cache hits immediate. Provide accessible names and a static reduced-motion alternative. Run npm run check:loading after lifecycle changes.

## UI acceptance

- Keep creation defaults separate from legacy rendering and migration. Use solid #EEEEEE fill, black stroke, full opacity and no effects for new closed native shapes and Pen paths. Preserve tool-specific stroke widths. Draw one board-contrast selection frame in screen pixels outside the artwork filter tree. Never use a secondary selection shadow. Use a floating, icon-centered Effects picker. Opening the picker alone must leave collapsed sections and the layout unchanged.

- Use the local Material Symbols Outlined subset and the shared registry. Stroke thickness uses `line_weight`. Spatial X positions and offsets use `arrow_range`, Y uses `height`. Apply the same mapping to shadow offsets, gradients and state overrides. Keep alignment, width, height dimensions, scale and distribution controls distinct. Center each symbol on the numeric field and verify the offline subset after registry changes.

- Prioritize compact, intuitive, icon-driven controls over explanatory copy. Keep paragraphs and instruction blocks out of routine inspector surfaces. Use semantic icons, accessible names, concise tooltips and contextual validation. Make compatibility limits discoverable through contextual details or compact warnings with expandable details. Put technical explanations in documentation. Preserve meaningful errors, security warnings, destructive confirmations and essential accessibility information.

- Give distinct functions recognizable semantic icons. Use the shared icon registry and central interaction metadata. Update the local font subset and verify all ligatures after extending the registry. Keep suggested triggers inactive and clone connections through one validated history transaction.

- Keep the interface visually driven and professional. Remove redundant counts, labels, explanatory text and decorative badges. Use compact contextual controls, purposeful whitespace and a clear hierarchy with few nested containers. Prefer familiar Material Symbols with accessible names and tooltips. Preserve meaningful warnings and statuses, clear keyboard focus, established tokens and all supported themes.

- Test the actual browser viewport and the independently sized inspector at 240, 260, 280, 300, 320 and 375 CSS px. Keep controls inside their panels and navigation, dialogs and popovers inside the viewport. Fix the layout at the source.
- Reuse shared numeric, color, dropdown and selection-control primitives and extend them when needed. Use consistent dimensions and semantic tokens. Browser-default visual controls require explicit approval.
- Remove duplicate controls, unnecessary placeholder messages and redundant wrappers. Use official Material Symbols where suitable and natural Google Sans Flex typography.
- Verify mouse, keyboard, touch and hybrid-input behavior. Review actual browser screenshots in light, dark and custom themes. Preserve existing spring motion and reduced-motion behavior.
- Work in small, independently verifiable batches. Run focused checks per batch, update the handoff immediately, and reserve the full regression suite for closeout.
- Keep Playground viewport-bound with internal panels. Preserve independent application chrome, board contrast and authored artwork.
- Use the shared inline icon, editable value with unit and flexible right-edge Material slider for bounded Design scalars. Keep specialized color controls faithful and precision grids at two columns where they fit. Expose stroke controls according to geometry and use the official Material Symbols title glyph for Text.
- Prefer content-sized controls and give icon-only segments equal, accessible targets. Add permanent UI only when it serves a clear function. Use Undo/Redo for edit recovery, keep inheritance restoration contextual and leave decorative Edited badges out of the inspector.
