# CAC Cloud & Community

CAC is free to use, open source, community driven and local-first. Guests can browse and preview public works, remix them in Playground, create and edit designs, save locally, export native files, and copy or download generated code. Users own their private documents and published repositories. CAC provides the editor, discovery and publication workflow. This document describes the agreed product direction and proposed architecture. No cloud services are deployed by this workstream yet.

## Proposed deployment and identity

| Responsibility | Preferred solution |
| --- | --- |
| Web hosting | Cloudflare Workers Static Assets. Serve the editor and preview assets directly. Apply the existing preview security headers to `export-preview.html` over HTTP and smoke-test its opaque origin and isolation from editor storage. Worker-generated responses set their own headers. [Static Asset headers](https://developers.cloudflare.com/workers/static-assets/headers/) |
| API | Cloudflare Workers for callbacks, sessions, publication orchestration and public discovery. GitHub Actions runs verification and deployment. |
| Public records | Cloudflare D1 for provider associations, publication and moderation records, and qualified usage aggregates. [Registry design](registry.md) |
| Identity | GitHub is primary. Prefer a GitHub App and least-privilege permissions after validating repository creation and writing. GitHub sign-in unlocks publishing, contributor identity and account management. |
| Private documents | IndexedDB for local drafts and an optional Google Drive provider for visible, user-owned files. Use stable provider IDs when linking accounts. GitHub and Google email addresses may differ. |
| Published source | Public repositories owned by the publishing users, with CAC indexing validated immutable versions. |

Use secure server-side sessions for GitHub operations. Keep provider credentials out of documents, generated packages and the standalone preview. Validate callback state, session expiry, disconnect/revocation and account switching in C3.

## Portable documents and local-first saves

Define a versioned `.cac` envelope around the canonical editor project. Include the document UUID, envelope and payload schema versions, and SHA-256 over the deterministically serialized payload. Validate byte size and complexity, input schema, stable and unique IDs, hierarchy references/cycles, and SVG and asset safety. Run bounded, sequential migrations on an isolated copy and validate the result before import. Keep the original available for recovery. Reject unsupported future schemas with an explanation. A checksum detects changes and provides no authenticity guarantee. Offer review and safe import or recovery for externally edited files that still validate after a checksum mismatch.

Save to IndexedDB locally first. Migrate older browser-local data without deleting the previous copy before successful verification. A storage provider interface isolates local revisions and the optional remote provider. Debounce Drive sync and check for unsynchronized changes when leaving Playground. Show independent local and cloud save status. Editing and export remain available offline, after token expiry and during provider failure.

Users who have connected Drive store visible CAC project files in a CAC folder using the narrowly scoped `drive.file` authorization. Users can rename, move, edit, download or delete those files. Identify documents using their UUID, Drive file ID and app metadata rather than filenames. Track local revision and last synchronized remote revision. If both sides change, keep both versions and offer recovery before overwriting either. Preserve pending local edits on disconnect or account switch. If a remote file is missing or externally changed, offer relinking, validated import, or a new file. Resume writes only after expiry or revocation is resolved.

If Drive is unconnected, offer a dismissible prompt when leaving Playground with unsynchronized work. “Keep your creations privately saved in your own Google Drive and access them from any device.” Remember dismissal and expose a deliberate connection option. [Drive API scope guide](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)

## Open provider questions and operating cost

- Target zero recurring operating cost within provider free tiers. Check Worker request/CPU, D1 read/write/storage, GitHub API/rate and Actions allowances, and any custom-domain costs before launch. Keep the editor on static routes, cache public reads and rankings, and degrade publication and statistics independently if quotas are exhausted. Free-tier terms and limits can change. [Static Assets limits](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) · [D1 limits](https://developers.cloudflare.com/d1/reference/faq/)
- Confirm that direct, visible CAC document editing and autosave with Drive complies with Google API terms and review requirements. Google lists backup of app content to Drive as a use requiring prior written consent. Do not treat Drive as a generic database or backup destination. Retain portable file import/export if the proposed integration cannot be approved. [Drive API Terms of Service](https://developers.google.com/workspace/drive/api/terms)
- Validate repository creation in the user's namespace, installation approval for the new repository, content-write permissions, token lifecycle, and recovery when permissions change. Record the actual least-privilege flow before C5. [GitHub repository endpoints](https://docs.github.com/en/rest/repos/repos#create-a-repository-for-the-authenticated-user)

## Independent delivery roadmap

| Milestone | Review outcome |
| --- | --- |
| C1 | Cloudflare deployment and production security |
| C2 | Portable CAC document format and IndexedDB persistence |
| C3 | GitHub identity and optional Google authorization |
| C4 | Google Drive persistence and workspace dashboard |
| C5 | User-owned GitHub repository publishing |
| C6 | D1 community registry and publication validation |
| C7 | Public Community Works interface |
| C8 | Usage metrics, Highlighted Top 10 and Trending |
| C9 | Contributor profiles, remix attribution and moderation |
| C10 | Open-source Contribute hub |

CAC Cloud has its own schedule and checkpoints, independent of CAC Core, Motion Studio and CAC Desktop.
