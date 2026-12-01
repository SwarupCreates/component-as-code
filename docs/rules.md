# CAC — Design and agent working rules

Apply alongside AGENTS.md, design.md, product.md and handoff.md. Existing approved decisions remain authoritative; flag conflicts rather than silently overriding. Consolidate overlapping rules by reference, not duplication.

## Design continuity
- Preserve established Material Design 3 language, Google Sans Flex, Material Symbols, semantic tokens, themes, responsive behavior and CAC branding. Reuse shared components and tokens; avoid arbitrary styling.
- One primary location for each action unless duplication has a clear UX purpose. Align related controls; use consistent dimensions, spacing, corner radii, icon alignment and interaction states. Cards that serve the same collection should share visual geometry.
- Keep desktop layouts unchanged when a task is mobile-only. Verify narrow and wide widths, overflow, touch targets, active states, keyboard focus, contrast and accessible labels. Use icons with labels/tooltips where meaning is unclear.
- Save status reflects actual persistence, including pending and failure. Destructive actions should be clear and recoverable where existing undo supports it.
- Technology logos represent actual capabilities; use a centralized mapping and fallback. Do not replace generic action icons with unrelated brand logos.

## Motion continuity
- Use existing Motion for React foundation and shared spring presets for platform UI. Prefer purposeful, restrained physics, anticipation and follow-through over abrupt changes or gratuitous animation.
- Keep editor chrome and authored component animation separate. Editor insertion/selection effects must not mutate exported transforms or state data. Preserve existing authored animation engines and custom spring/Bézier settings.
- Support reduced motion; ensure animations do not block interaction, cause layout jumps or leave stale state. Test interruption and reversal.

## Architecture and data integrity
- Keep a shared canonical component configuration for editor, preview and export. Preserve stable IDs and backward compatibility; explicitly plan migrations for schema changes. Define new predefined shapes centrally in [shapes.ts](../src/playground/shapes.ts) with capability flags so every advertised shape renders, animates, persists, and exports cleanly across supported engines (withdrawing unsupported styling such as editable gradients until cross-engine support exists).
- Reuse existing utilities; avoid parallel implementations and unrelated refactors. Keep generated components independent of CAC internals. Verify multiple instances and supported export engines.
- Keep application personalization (`cac.personalize.v1`, built-in seasonal palettes, custom dynamic seeds, and smooth chrome transitions) isolated from component artwork, saved projects, and exported code; keep dynamic color-generation dependencies lazy-loaded.
- Treat nested groups, transition delay migration and vector editing as architectural changes requiring a concise proposal and approval before implementation. Never silently lose existing project data.
- Preserve existing working functionality and security boundaries for standalone generated-code previews.

## Token-efficient agent workflow
- Start with AGENTS.md and handoff.md; inspect git status/current branch and only relevant source/docs. Read improvements.md for scope and this file for rules. Consult design/product/skills only as needed.
- Reconcile backlog with actual implementation; do not repeat completed work. Keep one small reviewable batch at a time. Use existing tests and targeted searches; avoid full repository scans, repeated summaries and unnecessary dependency additions.
- State assumptions, conflicts and blockers briefly. Ask only for material decisions. Do not implement future roadmap items without approval.
- Run targeted checks per batch and broader checks at milestones. Distinguish observed results from assumptions. Update handoff.md with changed files, decisions, actual checks, limitations and exact next task. Keep backlog status accurate. Do not commit or push without authorization; preserve unrelated working-tree changes.
