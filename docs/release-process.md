# Windows release checklist

For each major verified milestone use the [Nightly checklist](distribution.md) on the feature branch instead of the Stable merge and dispatch steps below. Keep the asset and recovery checks for both channels.

## Stable

1. Obtain approval for the version and scope. Follow [versioning](versioning.md), finalize the first changelog entry (remove any proposal label), refresh the handoff and review the diff. Preserve LF checkout rules. Run `npm ci`, `node scripts/distribution.mjs`, `npm run check:updates`, `node scripts/check-settings-browser.mjs`, production, Pages and Windows builds and the [native checks](distribution.md). Verify the installed version in a disposable profile.
2. With authorization, push the feature branch and require successful Windows validation and packaging. Merge through review, verify Pages and Windows on main and inspect the clean revision. Tag that exact commit with the matching annotated v-prefixed version only after approval. Verify the remote tag dereferences to main and contains the handoff.
3. Dispatch [Windows](../.github/workflows/windows.yml) on main with `release_tag` set to that tag. Require fresh validation, locked tests and packaging with matching SHA, version, checksums and dirty false. Reject CI packages. Review the source and artifact before approving windows-release. Keep publishing rights confined to that job. Only its signing step receives the protected updater secrets. For REL-02 verify the public early-access title and Latest status. Preserve all prior prereleases.
4. Download the published x64 EXE, NSIS installer and installer signature, latest.json and its signature, SHA256SUMS.txt, revision.json and notes.md. Check URLs, classification, all listed hashes and revision against the tag. Run the signed_delivery verification in [distribution](distribution.md) with the matching source and assets. Verify discovery from the previous release and reject altered metadata, wrong architectures, downgrades and modified installers. Updater signatures do not provide Windows Authenticode.
5. Record workflow and release URLs. Test a real in-app update, save, restart, full version, fonts, projects and cleared notices. Keep acceptance separate from build smoke tests.

## Failure and recovery

Stop on failed validation, approval, signing or integrity checks. Retain evidence. Retry infrastructure failures only against identical trusted inputs after confirming publication did not occur. Never move a tag or silently replace assets. Use a new version for corrections. Alpha.3 was tagged but unpublished after the clean-tree failure and superseded by alpha.4.

Keep encrypted offline backups of the existing private key with separate protected password recovery and restricted custody. Test restoration in isolation by verifying a test signature against the pinned public key. Never print secrets or put them in artifacts. On loss or suspected compromise freeze publication, restrict credentials, investigate and notify users. Without a trusted key, existing clients cannot authenticate a replacement. Plan an independently verified manual trust migration with explicit approval.
