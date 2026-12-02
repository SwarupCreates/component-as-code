# Community Works and publication

This is the proposed registry for [CAC Cloud](cloud.md). The current application still uses the typed local Component Library.

## Publishing from Playground

1. Save locally and attempt Drive sync if connected. If Drive is unavailable, retain local changes and allow publication from the locally saved version.
2. Create a separate immutable publication snapshot. Validate document structure, asset safety and redistribution rights. Show exactly what will become public and obtain explicit consent for the publication and necessary GitHub permissions.
3. Create a public repository in the user's GitHub account for the first publication. Commit the validated package and have CAC register that exact commit. Subsequent versions use the same registered repository and component identity. Retain the original private project.
4. List the version only after validation and status checks succeed. If the repository write succeeds but registration fails, resume registration by stable repository ID and commit SHA. A retry must not create a second repository or register a duplicate version.

The package can include `component.cac`, `metadata.json`, `README.md`, `LICENSE`, `thumbnail.webp`, generated Framer Motion, Anime.js and CSS source and necessary redistributable assets. The publishing account controls the repository. CAC may later validate and cache public payloads for distribution.

## Registry and version records

| D1 record | Minimum data |
| --- | --- |
| Accounts | CAC user ID, stable GitHub ID and provider associations |
| Components | Stable CAC component and GitHub repository IDs, creator, categories, tags, licensing, publication and moderation status, approved current version |
| Versions | Component ID, exact validated commit SHA, document path and checksum, public thumbnail reference, licensing snapshot, validation and publication timestamps |
| Usage and reports | Idempotent action records, qualified usage journeys, daily aggregates and abuse reports with moderation state |

Serve from validated commit snapshots rather than mutable branches. Preserve records and metrics across updates and repository renames. Recheck public accessibility and publisher authority when repositories are transferred, privatized or deleted. Suspend discovery on failed eligibility and invalidate any cached public payload. D1 holds public metadata and operational records, while private editor documents remain user-owned.

## Public discovery

Community Works replaces Component Library in the planned navigation alongside Playground, Contribute and Buy Me a Coffee. Official and community works coexist with attribution. Guests can search and filter by category or tag, preview animations, follow creator and repository links, remix isolated copies in Playground, and copy or download permitted code and documents. Contribute covers CAC source, bugs, features, docs, accessibility, translation and UI/UX. Publishing designs happens from Playground.

### Qualified Uses

Count successful remixes, the first meaningful edit of a remix, successful code copies, and successful component, native-file and starter ZIP downloads as qualifying actions. Passive views and playback do not qualify. Keep action-level statistics separately. The proposed headline metric counts one use per work per usage journey across versions and qualifying actions. Bind a journey to a signed first-party identifier and work ID, deduplicate retries with event IDs, and reuse the journey for derived copies and repeated exports. Determine journey expiry from measured repeat use and abuse patterns in C8. Avoid fingerprinting. Uses represent observed CAC activity, with no inference about production use or GitHub cloning.

Validate events on the server against discoverable work/version IDs and issued journey IDs. Apply rate limits and bot/abuse filtering. Aggregate per work and day with indexed ranking queries and cache the public lists. Provide All Works, Highlighted (Top 10 by all-time qualified uses), Trending (recent qualified uses with the window disclosed), Newest and Categories. Define a stable tie-break and do not inflate counts when telemetry fails. If limits are reached, keep discovery available through cached data and allow local remix and export independently of metric ingestion.
