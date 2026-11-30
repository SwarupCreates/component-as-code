# Working on Component as Code

Read [handoff.md](handoff.md) first when starting or resuming work. Check the current branch and working tree, including untracked files, before editing. The handoff describes the last reviewed snapshot. Later edits in the checkout may already advance it.

Read [the product story and plan](docs/product.md) for scope. For interface work, follow [the design guidelines](docs/design.md) and the web guidance in [the project-local Material 3 skill](skills/material-3/SKILL.md). Write React UI in TypeScript (`.tsx`). Run the interface locally for visual review. Keep the generic logo replaceable while Swarup designs the brand mark.

## Handoff for every push and release

1. As the final documentation edit before **every push**, refresh the root `handoff.md` against the actual outgoing changes. This includes documentation-only pushes and fixes on feature branches. Include the handoff in the commits being pushed.
2. Record the branch and scope, what changed, which features work, the checks actually run and their results, known issues or unverified areas, and the next action. Preserve the product story and current design decisions so the file can travel on its own. Link evidence such as a test, design file, or issue when available.
3. For a release, record the intended version, what users can do in that version, and its verification results **before tagging**. Tag the commit that contains the handoff. If the release is made from an existing push, ensure the target commit already contains the handoff for that version.
4. After publishing, verify the remote branch or tag points to the intended commit and that its tree contains the updated `handoff.md`. Report publication success only after that check. A failed check or push belongs in the working handoff until resolved.

Use the commits for detailed history. Keep `handoff.md` short enough to paste into a fresh chat.
