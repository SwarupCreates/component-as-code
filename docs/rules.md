# CAC — Design and agent working rules

Apply alongside AGENTS.md, design.md, product.md and handoff.md. Existing approved decisions remain authoritative; flag conflicts rather than silently overriding. Consolidate overlapping rules by reference, not duplication.

## Design continuity
- Preserve established Material Design 3 language, Google Sans Flex, Material Symbols, semantic tokens, themes, responsive behavior and CAC branding. Reuse shared components and tokens; avoid arbitrary styling.
- One primary location for each action unless duplication has a clear UX purpose. Align related controls; use consistent dimensions, spacing, corner radii, icon alignment and interaction states. Cards that serve the same collection should share visual geometry.
- Keep desktop layouts unchanged when a task is mobile-only. Verify narrow and wide widths, overflow, touch targets, active states, keyboard focus, contrast and accessible labels. Use icons with labels/tooltips where meaning is unclear.
- Save status reflects actual persistence, including pending and failure. Destructive actions should be clear and recoverable where existing undo supports it.
- Technology logos represent actual capabilities; use a centralized mapping and fallback. Do not replace generic action icons with unrelated brand logos.
- Use the shared [Icon](../src/components/Icon.tsx) and typed [registry](../src/components/iconRegistry.ts) for application controls. Use official Material Symbols Outlined geometry, a local font subset and consistent optical weights and alignment. Preserve upstream SVG geometry and viewBox when an asset is needed. Avoid AI approximations and competing icon libraries. Apply outlined-to-filled interaction where supported, give icon-only actions accessible labels and tooltips, and align custom cursor hotspots with their visual tip or grip. Keep technology marks, CAC branding and authored artwork in their own renderers. See the [iconography rules](design.md#button-icons).
- Keep tool cursors filled on the design artboard, using official filled geometry when available, a thin contrasting edge, and a measured hotspot. Scope custom cursors to the drawing board so Preview, exports, and the rest of the app retain standard pointer behavior. Application control icons rest outlined and fill on hover, keyboard focus, and press.
- Resolve cursor tones and editor overlays from the drawing board color. Keep theme tokens in application chrome and authored colors in artwork. Follow the viewport and compact control rules in [the design guide](design.md).

## Motion continuity
- Use existing Motion for React foundation and shared spring presets for platform UI. Prefer purposeful, restrained physics, anticipation and follow-through over abrupt changes or gratuitous animation.
- Keep editor chrome and authored component animation separate. Editor insertion/selection effects must not mutate exported transforms or state data. Preserve existing authored animation engines and custom spring/Bézier settings.
- Support reduced motion; ensure animations do not block interaction, cause layout jumps or leave stale state. Test interruption and reversal.
- Keep stroke trim visibility separate from authored opacity and test actual intermediate pixels at both contour endpoints.
- Keep decorative dashes independent of the normalized reveal. A decorative pattern must stay fixed in artwork space as the reveal travels.

## Architecture and data integrity
- Keep a shared canonical component configuration for editor, preview and export. Preserve stable IDs and backward compatibility; explicitly plan migrations for schema changes. Define new predefined shapes centrally in [shapes.ts](../src/playground/shapes.ts) with capability flags so every advertised shape renders, animates, persists, and exports cleanly across supported engines (withdrawing unsupported styling such as editable gradients until cross-engine support exists).
- Reuse existing utilities; avoid parallel implementations and unrelated refactors. Keep generated components independent of CAC internals. Verify multiple instances and supported export engines.
- Keep application personalization (`cac.personalize.v1`, built-in seasonal palettes, custom dynamic seeds, and smooth chrome transitions) isolated from component artwork, saved projects, and exported code; keep dynamic color-generation dependencies lazy-loaded.
- Treat nested groups, transition delay migration and vector editing as architectural changes requiring a concise proposal and approval before implementation. Never silently lose existing project data.
- Preserve existing working functionality and security boundaries for standalone generated-code previews.
- Keep Pen drafts out of the document until validated. A completed drawing or continuation is one history entry. Preserve geometry scope and stable IDs when extending a contour.
- Flush the current local project before changing the active project ID. Require confirmed storage writes and a readable destination before opening it. Keep failed work in the editor and offer a retry.
- Keep front-to-back layer presentation separate from back-to-front canonical paint and animation order. Convert visible drop positions to canonical slots after removing the moving layer.
- Preserve independent reflection flags through transform composition and inverse coordinate conversion. Apply reflection discretely so it cannot collapse animated scale through zero.

## Token-efficient agent workflow
- Start with AGENTS.md and handoff.md; inspect git status/current branch and only relevant source/docs. Read improvements.md for scope and this file for rules. Consult design/product/skills only as needed.
- Reconcile backlog with actual implementation; do not repeat completed work. Keep one small reviewable batch at a time. Use existing tests and targeted searches; avoid full repository scans, repeated summaries and unnecessary dependency additions.
- State assumptions, conflicts and blockers briefly. Ask only for material decisions. Do not implement future roadmap items without approval.
- Run targeted checks per batch and broader checks at milestones. Distinguish observed results from assumptions. Update handoff.md with changed files, decisions, actual checks, limitations and exact next task. Keep backlog status accurate. Do not commit or push without authorization; preserve unrelated working-tree changes.
