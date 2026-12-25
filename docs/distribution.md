# CAC distribution

## v0.2.0-nightly.11 · REL-06 replacement candidate

Owner authorized staging on feature/firstcommit-v1.0 only. The editor is unchanged from Nightly.10. The release uses checksum correction e9e03cc, mobile code 200011 and the same signing identities. Local digest fixtures, actionlint, version and ordering checks passed. Prior push validation passed the new negative tests. The corrected verifier also accepted all three original clean inputs and locally signed both APKs with pinned verification.

Require both push workflows green on the new SHA, signed emulator upgrade and unsigned iPad checks before tagging. Stage with scripts/stage-release.mjs --dispatch, then stop at fresh sign-mobile approval in windows-nightly. Verify protected signing, all downloads, OTA signatures and Pages after separate approval. Public Stable 0.1.0 and Nightly.9 remain unchanged. Never retry or replace the Nightly.10 tag. Full physical acceptance remains open.

## REL-06 · Nightly.10 publication blocked

Protected [run 51826297515](https://github.com/SwarupCreates/component-as-code/actions/runs/51826297515) on tag v0.2.0-nightly.10 at 464f911dfebcb3062f88f98005b49a68be363573 passed validation and Windows packaging. The approved sign-mobile job stopped before Android signing. GNU sha256sum recorded ./app-universal-release-unsigned.apk but the verifier required a bare filename. Both protected secret names are present. No key rotation or secret changes are needed for this failure. Publication, Windows OTA signing, public verification and Pages deployment did not run. Never move this tag or publish its staged assets manually.

The correction accepts only the expected filename or exactly one ./ prefix, with one record and the same mandatory SHA-256. Negative tests rejected wrong names, paths, extra records and altered bytes. Local verification of the original [mobile build](https://github.com/SwarupCreates/component-as-code/actions/runs/51824876898) confirmed clean metadata, both APK architectures and version code 200010, pinned Android signer, v2/v3 signatures and alignment, plus the unsigned iPad arm64 bundle. Both staged Windows checksums matched. No remote signing success is implied.

Live discovery found Nightly.9 on Windows, Android ARM64, Android x86_64 and iPadOS. Stable returned v0.1.0 on Windows and no compatible tablet release. Public Pages still serves Nightly.9 from 1c4b01b and Stable v0.1.0 from 7c75a31. A new validated tag and fresh protected review are required. Historical candidate instructions below do not authorize a Nightly.10 retry.


## REL-06 · coordinated releases from Nightly.10

Supersedes separate attachment instructions below. Keep the existing approved signing identities. On the original signing PC use PowerShell 7 and authenticated gh with transcription off. Confirm windows-nightly requires a reviewer and allows only feature/firstcommit-v1.0. Run `./scripts/configure-mobile-signing.ps1 -Environment windows-nightly -WhatIf` then, as owner, remove -WhatIf and confirm. The helper reads the existing release.p12 and DPAPI password under ~/.cac-android and pipes base64 CAC_ANDROID_P12 and CAC_ANDROID_PASS directly to environment secrets. Never print values, commit keys, use repository-wide secrets or overwrite a partial setup. Check secret names in Settings → Environments. Stable needs independent owner setup on windows-release for main and review of the opposite channel pin before a stable cut.

1. Update package, locks, Cargo, changelog and handoff. Require increasing SemVer. The mobile code encodes major × 100000000 + minor × 100000 + patch × 1000 + Nightly number (1–998, Stable 999). iPad build and Android code use this value, beginning at 200010. Preserve product identifiers and the pinned Android certificate.
2. Push once. Confirm windows.yml and mobile.yml push checks, simulator mount, local signed emulator upgrade and manual test status. Run `node scripts/stage-release.mjs` for preflight, then `node scripts/stage-release.mjs --dispatch` once. It tags the exact approved SHA and dispatches windows.yml. Never move a tag. A dispatch failure after tagging requires dispatch on the same branch with the existing release_tag after confirming identical HEAD and no previous release run.
3. Review the protected sign-mobile job. It fetches only the successful official push at that SHA, checks clean metadata, hashes, iPad arm64 bundle and unsigned status, and signs and checks both APKs. Review protected Windows publication separately. Windows signs the installer and manifest. Prepublication rechecks branch, tag, ordering, completeness and existing releases. One GitHub release contains all assets. Nightly is a prerelease with Latest disabled.
4. Public downloads must match GitHub digests, both checksum lists and revision records. Windows signature tests precede Pages. The Pages lock rejects stale releases. Confirm the live channel, version, revision and build ID. Retry failed jobs on the original run. For a partial draft investigate before recovery, never replace existing assets. Fail closed on expired artifacts, changed source, or missing secrets. The legacy mobile-delivery.ps1 is for local rehearsal and historical versions only.

## Nightly.9 · Publication verified

The first coordinated public sideload prerelease ([`v0.2.0-nightly.9`](https://github.com/SwarupCreates/component-as-code/releases/tag/v0.2.0-nightly.9)) is published from validated SHA `1c4b01bcd65bdeb403bbf404907210e4ee496f10` on `feature/firstcommit-v1.0` (`v0.1.0` remains `Latest`). Superseded Nightly.8 ([`51619600840`](https://github.com/SwarupCreates/component-as-code/actions/runs/51619600840)) is confirmed `cancelled` and unpublished with its tag untouched.

- **Workflows**: [Mobile packaging run `51627212717`](https://github.com/SwarupCreates/component-as-code/actions/runs/51627212717) (`ipad` + simulator Component Library launch, `android` `arm64`, `android` `x86_64`) and [protected Windows/Pages run `51631878450`](https://github.com/SwarupCreates/component-as-code/actions/runs/51631878450) (`validate`, `package`, `publish`, `verify-release`, `deploy`) completed `success`. Both workflows passed `actionlint`.
- **Pages (`d2d0e3c6-cc31-4136-ab10-5c4d8a5cca26`)**: Public root and `/nightly/` serve `0.2.0-nightly.9` (`revision` and `distributionRevision` `1c4b01bcd65bdeb403bbf404907210e4ee496f10`); `/stable/` retains `0.1.0` (`7c75a31151cf23285b22b5581e7d0c23963961bd`, `buildId` `ff275765-8190-4a41-898c-6fe0fc134b38`). Verified via `CAC_LIVE_WEB=1 node scripts/check-web-channels.mjs` (Chromium and WebKit) and unmocked Chromium/WebKit live Library download card checks resolving exact `v0.2.0-nightly.9` Windows, Android ARM64, and iPadOS unsigned IPA URLs.
- **Public release verification (`13` assets)**: Verified public Windows digests (`node scripts/coordinated-release.mjs files`), Rust OTA/NSIS signature test (`cargo test --release --locked --manifest-path src-tauri/Cargo.toml --features tauri/custom-protocol signed_delivery -- --ignored` -> `test updates::tests::signed_delivery ... ok`), HTTP `200` `HEAD` downloads, `scripts/mobile-delivery.ps1 -Run 51627212717 -PublishedRun 51631878450` attachment/digest checks, pinned Android certificate `1b26c835c6749904332747c05af0525618bdd90aff8142b6b03798b6d88be421` (`versionCode` `200009`), unsigned iPad IPA cleanliness (`Payload/CAC.app/Web/index.html`, no profile/signature), and Android 15 `x86_64` emulator offline upgrade/launch over `0.2.0-nightly.8` (`CAC_Test35`).
- **Published deliverables & SHA-256 digests**:
  - `CAC-0.2.0-nightly.9-windows-x64-setup.exe` (`3,742,982` bytes): `a40f273641c0a60ce9a9f02c2e7cb6c52e492c9a3dfa0d9fd4888d5f616a3ad7` (plus `.sig` `b4a6a8f44de533b0ca8d9ed1b255875578c0fd0e00aa3f52691f243bd9836c5c`, `latest.json` `b95e2505e8c7fad810b9c863291d73a70249b705435594e2f067dfa71b55fdbe`, `latest.json.sig` `485f0010327f41cc48b9e2bff2527a1669dbe5927a06bca140250e4301b72d1e`, `revision.json` `bb389480453c2005750c25a3f04760d67912f71a55ab1761afc6f0d2d4b6177e`, `notes.md` `07cb478a54716d064451c2f0799cec47630ed1cc5d27911c1968f1e7898868a3`, `SHA256SUMS.txt` `ed3ca9d4a2fcb068d996da09d78196b6b7181c43d91c1997eb21c01ab811721d`)
  - `CAC-0.2.0-nightly.9-windows-x64.exe` (`13,222,400` bytes): `8418aa412b5eb38e6c7906332b6c3efe27c577673799e37db54248f0e4f71a14`
  - `CAC-0.2.0-nightly.9-arm64.apk` (`13,567,848` bytes): `4c8a9b150f4fcbdebcb1feb30e129b4260fd5efe1820cd7d448801844efebb57`
  - `CAC-0.2.0-nightly.9-x86_64.apk` (`14,100,325` bytes): `c70fec8c6270bcdb2b5270a09649250b4077f27bfdcd5c4154e874b0ddca295b`
  - `CAC-0.2.0-nightly.9-ipad-unsigned.ipa` (`1,263,466` bytes): `4f715b498cbf894e1aa8265a1d01b286b4c3e7caf20564ff6b8706c3278e5b62` (plus `mobile-revision.json` `8c8506776a20cde140cacfe8f61f46c3983f059769f5e7da2f69d584005bc22e`, `MOBILE-SHA256SUMS.txt` `4ea289d836a60d2278c2f573d4c2db8028cb8ff68ce62b1963fa02fbc18c3400`)
- **Physical device caveat**: Trial build `f993259` opened cleanly on the physical iPad and full regression on physical ARM64 Android and physical iPad remains pending. External testers must sign `CAC-0.2.0-nightly.9-ipad-unsigned.ipa` with their own Apple account (see [iPadOS guide](ipados.md)).

### Trial loader history (`f993259`)


Physical iPad launch PASS (user confirmed). The original 8a4e60a build and HTML-only trials stayed white, including a static marker. The native rebuild reads the entry directly from Bundle, normalizes both asset paths and keeps the private origin. This isolates the failure to the startup path without proving the precise failed guard. [Temporary build f993259](https://github.com/SwarupCreates/component-as-code/actions/runs/51624677441) passed unsigned IPA checksum, clean revision, bundle identity and CSP hash checks. xtool installed it in place. The simulator launch assertion passed and the screenshot showed the component library. User reported normal operation after the offline reopen and saved-shape smoke check. Full physical regression remains pending for rotation, gestures, Pencil, inspector, keyboard, file round trips, font persistence, Preview and export. Use mobile-output/CAC-iPad-f993259-renewal.zip for renewal. Hold Nightly.8 distribution. Never substitute this trial for the frozen tag or distribute the old iPad build.

## REL-05 · tablet packaging

### Nightly.8 protected checkpoint

Nightly.7 published and Pages verified at 76a08a9. Nightly.8 tag and feature/firstcommit-v1.0 both resolve to 9eae2c9c9c621e467527b3a0d2a30116cf07bc2a. The tree matches db99605. Windows CI 51443790042 and mobile CI 51443789996 passed. [Protected run 51619600840](https://github.com/SwarupCreates/component-as-code/actions/runs/51619600840) reached windows-nightly approval after validation and packaging. Checked Windows release metadata (dirty false), PE x64, both SHA-256 digests, release notes and Pages build 45833229-ab83-4051-a0ff-5cda630a1405. Default and Nightly match the tag, Stable remains 0.1.0. Staged card tests with simulated release metadata selected the expected asset for Windows, Android, iPad and touch-capable desktop-mode iPad.

Both signed APKs and the unsigned device IPA are in mobile-output/9eae2c9c9c621e467527b3a0d2a30116cf07bc2a/delivery. Verified v2/v3 pinned Android signer, mobile checksums, unsigned IPA structure and source metadata. Android 15 x86_64 emulator confirmed exact installed APK digest, offline launch and restored artwork. Physical Android acceptance pending. Keep the branch fixed. After reviewer approval verify public Windows signatures, digests, OTA and live Pages first. Keep the staged iPad asset quarantined until a corrected coordinated candidate is validated. Do not re-tag or resume ordinary development.

### Coordinated Nightly checklist

1. Sync package.json, lockfiles, Rust and changelog. Use one increasing unused Nightly. Push the reviewed feature/firstcommit-v1.0 SHA with the handoff. mobile.yml runs on this branch and produces android-arm64-unsigned, android-x86_64-unsigned and ipad-unsigned. windows.yml validates and packages Windows. No signing credentials belong in mobile CI.
2. Require both runs green. On the signing PC in PowerShell 7 set ANDROID_HOME and JAVA_HOME per android.md, ensure JDK bin and gh are on PATH and run ./scripts/mobile-delivery.ps1 -Run MOBILE_RUN_ID. It verifies the successful official feature push, source SHA, checksums, ABI and clean metadata, signs locally with the pinned Android identity and rejects provisioned Apple bundles. Inspect mobile-output/<sha>/delivery. Test x86_64 in a disposable emulator. Keep the personal Apple workflow private.
3. After verifying both runs, tag their exact SHA once and push the tag. Run gh workflow run windows.yml --ref feature/firstcommit-v1.0 -f release_tag=vVERSION. Verify the Windows and Pages candidates at this same SHA. Stop for windows-nightly reviewer approval. No automatic merge or publication from a branch push.
4. After authorized publication and successful public signature, digest and Pages verification, run ./scripts/mobile-delivery.ps1 -Run MOBILE_RUN_ID -PublishedRun WINDOWS_RELEASE_RUN_ID to add the signed APKs, unsigned IPA, mobile-revision.json and MOBILE-SHA256SUMS.txt to that exact prerelease. Never overwrite existing assets. Verify public downloads and card choices. The separate attachment step keeps Android signing on the Windows custodian machine. Until attachment, the card falls back to Releases. Only upload verified files after approval.
5. Retry transient failures on the original run with gh run rerun RUN_ID --failed. Revalidate source changes from a fresh SHA. Never retarget a published tag. Stop on conflicting assets, bad signatures or dirty output. If a signed APK was already uploaded retain its exact bytes for recovery.

### Initial packaging evidence

[Mobile run 51435141055](https://github.com/SwarupCreates/component-as-code/actions/runs/51435141055) passed both jobs at clean 8a4e60a9ca0965aa2f742532c0a5abaff2e5b4e9 on codex/mobile-build. Verified artifact digests and revision metadata, then signed the CI ARM64 APK locally. No public release. Deliver mobile-output/<full SHA>/android/CAC-0.2.0-nightly.8-arm64.apk and ipad/CAC-0.2.0-nightly.8-ipad-unsigned.ipa under the same revision. Apple personal signing, physical installation and device acceptance remain pending.

- Signed ARM64 APK SHA-256 cc9582388dfa1203c15334bc3fcb121f6eea2d2e50bb3b796d01621e0aaa92c1
- Android signing certificate SHA-256 1b26c835c6749904332747c05af0525618bdd90aff8142b6b03798b6d88be421
- Unsigned IPA SHA-256 215853c042bf018117dd4b22b3bf1541a3aeb8e1625d503b44aed7659501482b

The Android CI revision file describes the unsigned input. Use the adjacent .apk.sha256 for the signed file. The signing key stayed local. iPad verification covered archive integrity, arm64 executable, version 0.2.0 build 8, device family 2, bundled editor references, fonts and theme CSP hash. No profile or signature present.

The independent mobile.yml workflow validates unsigned Android and iPad packages from the same push to codex/mobile-build. Verify revision.json against the intended SHA and recompute checksums. Follow [Android signing](android.md) locally and [personal Apple provisioning](ipados.md) privately. Require coordinated Windows and Pages verification on the same SHA plus protected approval before distributing any Nightly APK. Keep unsigned artifacts out of release channels.

## Nightly.6 · Publication verified

[Protected run](https://github.com/SwarupCreates/component-as-code/actions/runs/50599372677) completed including Pages. The [prerelease](https://github.com/SwarupCreates/component-as-code/releases/tag/v0.2.0-nightly.6), annotated tag, remote handoff and clean Windows revision matched 7a8f75b3f003047c10c94b3655e2fca68293646d. Verified eight public asset digests, binary checksums and both downloaded signatures with signed_delivery. Public root and Nightly served build 01054885-67ef-4d66-8cbe-9d9fc9f788bf. Stable 0.1.0 remained Latest at 7c75a31, build 41daf485-6dc0-4586-97ea-16c3cdf915bb. Chromium and WebKit passed live switching, isolated project storage, preference persistence, installer resolution and simulated save failure. A disposable Nightly.5 profile showed Stable 0.1.0 and offered Nightly.6 on opt-in. No install or manual acceptance.

## Nightly.5 · Publication verified

[Run 50520411167](https://github.com/SwarupCreates/component-as-code/actions/runs/50520411167) passed all five jobs. [Published prerelease](https://github.com/SwarupCreates/component-as-code/releases/tag/v0.2.0-nightly.5) matched tag, handoff and clean release SHA ea4d6cc997ced370a73f7077d23242f8f6bf3ada. Verified all eight public SHA-256 digests, both binary checksums and the Rust signed_delivery test on the downloaded manifest and NSIS files. Stable 0.1.0 remains Latest.

Public root and Nightly build 5ca0a476-9e59-40da-9021-f608b9a571f7 matched Windows Nightly.5. Stable build 9edab079-3c29-42d8-aee3-58457cc23cf1 retained editor 7c75a31. Chromium and WebKit switched both ways against live Pages with real release links, persisted preferences, separate project edits and simulated save failure. The matching Nightly.4 executable in a disposable WebView2 profile listed Stable 0.1.0 without downgrade and offered Nightly.5 only on opt-in. No installer launched. User OTA acceptance and earlier manual reviews remain open.

## REL-04-R1 · Addressable web channels

[Run 50514879894](https://github.com/SwarupCreates/component-as-code/actions/runs/50514879894) passed all five jobs. Nightly.4 reached Pages at aead00ea4a7b698cd090296b8900d69d79c33b77, build c3f70a98-647d-401d-8939-1872ac24a05c. The public HTML referenced index-D-tw5piK.js from the same archive. Fresh Chromium and WebKit showed Nightly.4 as the web build and 0.1.0 as Latest release. No web selector existed. The response advertised 600 seconds of cache lifetime. The original session's cache state is unknown. Manual REL-04 acceptance did not pass.

The root opens the primary verified version unless the user saved cac.webChannel. Explicit /stable/ and /nightly/ links open their own editor. A preference is recorded only by Settings. Before switching, fetch uncached destination metadata, validate the channel, save through the existing editor callback and block on any error. Preserve the route and use a build-specific query on switch and explicit reload. No automatic reload during editing. Stable uses cac.stable.saved-components.v1, cac.stable.active-component-id.v1 and cac-stable-local-fonts. Existing data remains accessible on Nightly. This isolates projects and fonts even when schemas appear compatible.

Use npm run build:pages with full Git tags. The [builder](../scripts/build-web-channels.mjs) pairs the current candidate with verified Stable 0.1.0 at 7c75a31 plus a reviewed web-only adapter for switching, reload, downloads and isolated storage. Stable is a rebuild, not a byte-identical copy of the historical website. Each manifest carries editor revision and distributionRevision. Dependency drift, missing tags or unreviewed track changes block the build. Before the next Stable release, review the opposite Nightly pin and storage adapter for both tracks. Keep historical sources immutable.

The protected workflow checks both revisions and polls the three live manifests. After deployment run the [channel browser fixture](../scripts/check-web-channels.mjs) with CAC_LIVE_WEB=1 against the public site in disposable contexts. That fixture simulates installer metadata. Also verify real installer links from the live site separately. The web card accepts only exact uploaded version-bound Windows x64 NSIS, Android ARM64 and unsigned iPad IPA assets from the matching official release and falls back to Releases. No installer runs in web Settings.

## REL-04 · Coordinated releases

REL-04 requires coordinated distribution after every major verified milestone. Build Pages and Windows from one validated SHA. Publish through protected approval, verify the public Windows downloads and both OTA signatures, then deploy that run's Pages artifact and check live version, channel, revision and build ID. Include Nightly on the primary website. Desktop Nightly stays opt-in. Never deploy from a push alone, superseded release or failed publication. Retry failed jobs on the original run.

Use windows.yml for both channels. Keep the legacy standalone pages.yml workflow disabled, including on main. Before any future Stable dispatch, bring the coordinated workflow to main through separate approved review. Do not deploy from an older workflow. Retain the github-pages environment restrictions to main and feature/firstcommit-v1.0. Signing stays exclusively in the corresponding Windows environment.

Release validation archives the Pages build for 14 days. After publication, verify-release downloads the eight public files, checks GitHub digests, SHA256SUMS, channel, release kind and clean SHA, then runs the ignored Rust signed_delivery test with the trusted key. The serialized deploy job checks public SemVer order again under the Pages lock, deploys only the same run's artifact and polls version.json. An ahead published version blocks an older retry even if the newer site is pending. If verification, deployment or propagation fails, rerun failed jobs only while the artifact remains. Do not rerun signing or recreate the release. After expiry, cut a fresh reviewed checkpoint.

## Nightly.3 publication

[Protected run](https://github.com/SwarupCreates/component-as-code/actions/runs/50512403496) published [Nightly.3](https://github.com/SwarupCreates/component-as-code/releases/tag/v0.2.0-nightly.3) from 165aa81f8a1a7edd923218e41da7955ffa78dd3a. All eight GitHub digests and sizes, both binary checksums, clean release metadata and the Rust manifest and NSIS signature test passed. No installed update or manual acceptance inferred.

## DES-EFX-02A · Nightly.2 publication verification

[Nightly.2](https://github.com/SwarupCreates/component-as-code/releases/tag/v0.2.0-nightly.2) published as a prerelease at 41b1f38b19c61db0cf1f7f88fdb150d2f25331e2. [Protected workflow](https://github.com/SwarupCreates/component-as-code/actions/runs/50501672549) passed validate, package and publish. All eight public files, clean release metadata, SHA-256 checksums and updater signatures verified. The published Nightly.1 EXE discovered Nightly.2 on the live channel in a disposable WebView2 profile. No installation. Stable Latest and public Pages remain v0.1.0.

GitHub was waiting for windows-nightly review. Codex submitted the owner's explicit approval through the designated account. Tag, feature branch, workflow and revision.json matched, including the tagged handoff. Metadata reported nightly, release and dirty false. Both product versions matched 0.2.0-nightly.2. All eight public downloads matched GitHub sizes and digests. Both executables, checksums, notes and revision matched the protected package. Manifest notes, notes.md and release body agreed after line-ending normalization.

- Standalone EXE SHA-256 3EA9D73C04A13C5E68C9633306F13BB0FB85D755DFF5CAA9E8F22D515AFC568D
- NSIS SHA-256 F3B2F59925FAF8D39952355D9D44CD303A0F1EBAC151DDF327D17C8429FB265F

The release-mode Rust signed_delivery test used the downloaded files as a temporary fixture. It verified latest.json.sig, platform, version, URL and installer signature against the unchanged trusted key. Changed bytes, platform and version were rejected. The Windows installer has no Authenticode signature. The standalone executable is checksummed.

Nightly.1 showed Stable 0.1.0 without an update offer. Selecting Nightly fetched the live feed and authenticated manifest, displayed Update now for Nightly.2 and showed two notification dots. Installation and restart remain pending manual acceptance. The [Pages run](https://github.com/SwarupCreates/component-as-code/actions/runs/49626089573) still points to 7c75a31 with unchanged live build ID 606ccf65-05f8-4f94-8ae1-3361edd85325.

## REL-03 publication verification

[v0.2.0-nightly.1](https://github.com/SwarupCreates/component-as-code/releases/tag/v0.2.0-nightly.1) published as a prerelease from e63f7a47458fc0073412f154a8e9381b97996a12. [Protected workflow](https://github.com/SwarupCreates/component-as-code/actions/runs/50481923604) passed validation, package and publish. All eight public downloads, binary checksums, clean revision and updater signatures verified. Stable Latest and public Pages remain v0.1.0. Manual Nightly installation and inspector review pending.

GitHub still showed a pending review after chat approval. Codex submitted the owner's approval through the designated account for windows-nightly. No protection changes. Tag and release metadata agree, channel nightly, kind release, dirty false. Both Windows product versions match. All assets matched GitHub sizes and SHA-256 digests. Both binaries matched SHA256SUMS.txt and the protected package. Release body, manifest notes and notes.md agreed after newline normalization.

The Rust signed_delivery test used the public download directory as its temporary fixture. The embedded key is unchanged since Stable. The detached manifest signature and version-bound NSIS signature passed, including exact URL, platform and Tauri verification. Tampered data, bad architecture and mismatched version were rejected. No Windows Authenticode signature. Standalone EXE is checksummed. [Last Pages deployment](https://github.com/SwarupCreates/component-as-code/actions/runs/49626089573) remains at 7c75a31, live build 606ccf65-05f8-4f94-8ae1-3361edd85325.

### First Nightly installation from v0.1.0

Both tagged discovery implementations were exercised with the public feed. v0.1.0 cannot opt in. The new selector defaults to Stable and only explicit Nightly selection offers a newer preview. Neither equal nor older versions were offered. To join now, save work, exit CAC and copy the entire %LOCALAPPDATA%\com.swarupcreates.componentascode folder to a safe location. Preserve original local fonts. Verify the published x64 setup SHA-256 against 77DD2E917F2704F356E883E10560FD535733AFE3DDF41E35FB20E3B5F5B6FF4F. Run setup under the same Windows account using the existing install location. Do not uninstall or remove data. Confirm projects, fonts and preferences before editing. Select Nightly in Settings and relaunch to confirm persistence. Stable waits for a higher regular release. Actual OTA needs a subsequent signed build.

## REL-03 · Mandatory Nightly after major technical milestones

Stable remains manually approved from main. Nightly (Canary) targets 0.2.0 for the new authoring capabilities. Increment the positive numeric suffix from 0.2.0-nightly.1. Keep historical tags immutable, including failed attempts. Minor CSS fixes may wait. Document manual reviews separately.

1. Run relevant checks, synchronize versions and release notes, update handoff last, commit and push feature/firstcommit-v1.0. Block on build, regression, critical security or integrity failures. Require successful Windows validate and package. Tag that exact SHA with the annotated v-prefixed version and push only that new tag.
2. Run `gh workflow run windows.yml --ref feature/firstcommit-v1.0 -f release_tag=v0.2.0-nightly.1` with the actual tag. The shared workflow checks the tag, branch head, version and previous tags and repackages in release mode. Check revision.json, release kind, clean tree, notes, binaries and hashes before approving. Never promote push artifacts.
3. windows-nightly permits only this exact branch. SwarupCreates must review and admin bypass is disabled. This sole collaborator can self-review. Add an independent reviewer and prevent self-review when possible. Existing identity provisioned via the protected procedure below. Keep windows-release exclusive to main. No PR signing. Review workflow and signing code before granting access.
4. Only approved publication signs NSIS and latest.json and creates a prerelease with Latest explicitly false. Verify eight assets per [checklist](release-process.md), Stable Latest, channel discovery and real OTA separately. Future platforms should add platform-specific packaging and signing jobs under the same revision gate with distinct assets and authenticated platform entries.

Windows defaults to Stable even on a Nightly installation. Opt-in persists at cac.updateChannel. Nightly also accepts newer regular releases. Switching back never downgrades. A full first page without a regular release triggers a Latest lookup. v0.1.0 predates opt-in and requires deliberate Nightly installation or a future Stable upgrade. Test historical signatures with CAC_STABLE_FIXTURE pointing to published v0.1.0 files and the ignored signed_stable_fixture test.

REL-04 supersedes the Stable-only web policy. Keep the primary origin and existing workspace storage.

Windows first, zero-cost-first. Keep the shared [interface entrances](design.md#interface-entrances) and web sandbox. This supersedes the older D1–D4 scheduling and wrapper options in [desktop planning](desktop.md). Keep one authoritative repository and one shared React/TypeScript frontend. Isolate native packaging and platform adapters from the browser, GitHub Pages, sandbox and generated exports.

1. **APP-01A** Integrate Tauri and produce the first Windows EXE.
2. **APP-01B** Automate Windows builds in GitHub Actions. Generate downloadable development executables after successful feature-branch validation. Keep generated binaries out of Git.
3. **APP-01C** Verify installation, offline operation and persistence across restarts and upgrades.
4. **APP-01D** Publish versioned installers through GitHub Releases and verify secure application updates.

Future targets include a PWA, Android APK, macOS DMG and experimental xtool-based iPadOS/iOS sideloading. Paid Apple Developer Program membership is deferred. Google Play registration requires thorough Android tablet testing followed by explicit user approval.

## REL-02 · v0.1.0 regular early access

[Alpha.5](https://github.com/SwarupCreates/component-as-code/releases/tag/v0.1.0-alpha.5) shipped at f4f9bbc through [protected run 49548179886](https://github.com/SwarupCreates/component-as-code/actions/runs/49548179886). Eight assets listed. Manual 20/20 and direct alpha.4 upgrade accepted. See [acceptance history](overnight-review.md).

The regular build preserves runtime, origin, app ID, signing key and storage. Package version drives Settings, build metadata and the stable channel. [Protected release 49627114599](https://github.com/SwarupCreates/component-as-code/actions/runs/49627114599) passed all jobs. GitHub still showed a pending review after chat approval, so Codex submitted the user's approval through the designated reviewer account with attribution. No protection changes. [v0.1.0](https://github.com/SwarupCreates/component-as-code/releases/tag/v0.1.0) is public, regular and Latest. The tag and main resolved to 7c75a31151cf23285b22b5581e7d0c23963961bd with matching handoff. revision.json reported stable, release and dirty=false.

All eight public assets matched GitHub SHA-256 digests. Both binaries also matched SHA256SUMS.txt and the protected package. The standalone EXE was 13,200,896 bytes and NSIS was 3,722,478 bytes. Manifest notes matched notes.md and the release body. The first test invoked against stale local alpha.3 metadata failed the version check. With the published files staged, the existing signed_delivery binary passed manifest and x64 installer signatures, signed version, expected URL and negative checks for tampering, architecture and version. Prior local fixtures restored.

Signed-out Chromium showed the Latest release in the sidebar. README badges, downloads and live Pages 0.1.0 verified. An isolated copy of the installed alpha.5 executable discovered 0.1.0 at startup with the banner, both dots and Update now. No installer launched during technical verification. The user subsequently confirmed 10/10 manual OTA acceptance from alpha.5 to v0.1.0.

## Alpha.5 candidate · historical prepublication checks

[Installation](installation.md) · [Version policy](versioning.md) · [Protected release checklist](release-process.md)

User-confirmed genuine OTA from local alpha.2.1 to published alpha.4 passed. Original alpha.2 failed. The recovery updater, native adapter, controller and Tauri configuration matched the working sources byte for byte. A fresh corrected discovery in the alpha.2 context took 2.89 s, then verified 3,698,018 bytes in 2.57 s. No installation during verification. Alpha.4 can accept a newer signed alpha or regular version if its requests finish in time. Persistent timeout may require one verified in-place update after publication.

Local build and NSIS product versions both report 0.1.0-alpha.5. Disposable WebView2 passed isolation, offline Settings, Preview, export and persisted graph/layers/engine. Both browsers passed deployment-change simulation and Settings checks. Live Pages still reports alpha.4. Windows and Pages actions now pin Node 24 revisions (including the composite Pages uploader's Node 24 artifact action). The application build still runs Node 22. Actionlint passed locally. Await remote validation and protected approval. Do not distribute local binaries.

For signed delivery tests, use a disposable checkout of the exact release with matching assets in delivery/ and desktop UI built. Run `cargo test --release --locked --manifest-path src-tauri/Cargo.toml --features tauri/custom-protocol signed_delivery -- --ignored`. The live_alpha4 diagnostic requires an older package context. Never lower the authoritative version to run it.

## Alpha.4 verification record

Branch feature/firstcommit-v1.0, main and the annotated v0.1.0-alpha.4 tag all resolve to [5ffccb11cb14bc42d7b2cf6c11ec8eb924b5715d](https://github.com/SwarupCreates/component-as-code/commit/5ffccb11cb14bc42d7b2cf6c11ec8eb924b5715d). Verified the handoff blob on each. [Feature Windows](https://github.com/SwarupCreates/component-as-code/actions/runs/49490844073), [feature Pages](https://github.com/SwarupCreates/component-as-code/actions/runs/49490844071), [main Windows](https://github.com/SwarupCreates/component-as-code/actions/runs/49491927376) and [main Pages](https://github.com/SwarupCreates/component-as-code/actions/runs/49491927356) passed. The deployed version.json reported alpha.4.

[Protected dispatch 49492507589](https://github.com/SwarupCreates/component-as-code/actions/runs/49492507589) passed source validation and Windows packaging. All three artifacts were downloaded, checksummed and verified against the source SHA and alpha.2 public key. The dedicated release build reports dirty=false and kind=release. Its EXE is 13,135,872 bytes with SHA-256 95090c46ea6e90da5a0e1f59e032c55bcc15c29dc0739a4252b26b7f1fd594eb. Its installer is 3,698,018 bytes with SHA-256 bc1bd515c04e95e6096f63227f48a49718d05d185c196f637e2cbe824d50d949. The required review was approved. All three jobs succeeded. [Published GitHub prerelease](https://github.com/SwarupCreates/component-as-code/releases/tag/v0.1.0-alpha.4) on 2026-12-15 at 08:09:58 UTC. All eight public HTTPS downloads matched GitHub sizes and SHA-256 digests. Both binaries also matched the packaged SHA256SUMS.txt. The release body matched notes.md and the manifest. The annotated tag, clean revision.json and workflow SHA match. Verified latest.json.sig, the exact x64 installer URL, detached setup signature, Tauri signed version and installer bytes against the key embedded in installed alpha.2. Negative tests rejected changed bytes, a wrong version and a wrong architecture. The standalone EXE is checksummed. The OTA signature covers NSIS, separate from Windows Authenticode.

All three job warnings concern [Node 20 action deprecation](https://github.blog/changelog/2025-09-19-deprecation-of-node-20-on-github-actions-runners/). The runner used Node 24 for these actions. The alpha.5 candidate refreshes the pinned checkout, setup-node, cache, upload-artifact and download-artifact revisions. No republish needed for these warnings.

### Native discovery evidence

The live API selected alpha.4 directly for alpha.2. Archived alpha.2 ran with a new disposable WebView2 profile. It listed the correct release, but both startup and manual checks showed Update service unreachable and no dots or banner. Its 12-second metadata request timed out. An isolated diagnostic from the tagged source with alpha.2 package context and a 90-second metadata budget retrieved the same manifest in 21.23 seconds and its signature in 45 ms. Tauri independently located the same release in 21.21 seconds, downloaded all 3,698,018 bytes in 21.64 seconds and verified the signature and exact bytes. The subsequent APP-OTA-R1 investigation below isolated the stall to TCP connection establishment on the redirect target. No running installation, published file or repository code was changed by this diagnostic. No installer launched. The later corrected alpha.2.1 upgrade passed. Local evidence in C:/workspace/cac-verify-a4-49492507589/discovery/native-settings.png.

## APP-OTA-R1 · 2026-12-15 · local source only

### Timing evidence

Measured the public alpha.4 latest.json path on this Windows host. A direct curl timing of github.com showed DNS 19 ms, TCP another 38 ms, TLS another 42 ms and HTTP 302 at 138 ms. A separate complete redirect-following request finished in 189 ms. The redirected release-assets.githubusercontent.com hostname returned four IPv4 addresses. Using the same hostname and certificate verification to compare the addresses, 185.199.109.133 failed to connect within a 1.5 s probe. The other three reached HTTP 200 in 29–41 ms, including 6–21 ms TCP, 15–17 ms TLS, 5–8 ms to first byte after TLS and under 1 ms for the 1,313-byte body. These timings are separate samples and the address ordering can vary.

Watching the original Rust diagnostic's own sockets showed 185.199.109.133 in SYN_SENT until fallback to 185.199.108.133 at about 21 seconds. The same stall recurred for the plugin's separate metadata request and installer connection. Manifest, plugin check and download measured 21.24, 21.43 and 21.60 seconds respectively with an extended diagnostic timeout. The shipped 12-second request expired before TCP fallback. The point of failure is established. Its upstream routing, filtering or service cause is unknown. Do not hardcode the observed IPs or disable TLS.

### Recovery and authentication

The new transport bounds connection establishment at 8 seconds, shared among available addresses by the connector. Each metadata request has a 15-second timeout. The signed discovery phase defaults to 45 seconds overall. Set CAC_UPDATE_METADATA_TIMEOUT_SECS in the launching process before startup to tune this phase, clamped to 10–120 seconds. Release-list requests have their own 6-second attempt timeout. Both paths make up to three attempts with 350 and 1,050 ms asynchronous delays for transient failures. Rate limits, Retry-After, bad metadata and signatures do not trigger automatic retries. A failed signature-file request does not refetch a successful manifest. The existing 90-second package timeout remains separate.

The native mutex and shared controller guard concurrent checks. The manifest and detached signature use the same HTTPS client. After authenticating the exact bytes with the embedded public key, pass the parsed document directly to Tauri restore_update. Keep channel, monotonic version, platform, URL and signature checks, requireSignedVersion and Tauri package verification. Only explicit user actions download and install in the application. Offline errors leave editing available and are distinct from a successful empty search.

### Verification and limits

- Two live release-mode Rust runs with alpha.2 package context against published alpha.4 authenticated discovery in 2.56 and 2.25 seconds and verified 3,698,018 bytes in 2.30 and 2.57 seconds. Reproduce with cargo test --release --locked --manifest-path src-tauri/Cargo.toml --features tauri/custom-protocol live_alpha4 -- --ignored --nocapture. This opt-in test only downloads and verifies.
- Isolated patched WebView2 probe using alpha.2 package context and no download or installation commands showed the live banner, both dots, Settings and successful manual refresh. See C:/workspace/cac-ota-r1-probe/evidence/native-offer.png and native-settings.png. This probe is not a distributed application.
- Locked Rust retry and channel tests, check:updates, Chromium/WebKit Settings fixtures, desktop UI, production and Pages builds passed. Fresh Chromium and WebKit sessions on Pages reported 0.1.0-alpha.4 and build bee2037b-b594-4717-9247-093d8757e0b9. The deployment browser test passed on production and Pages paths using a simulated new build ID. Visibility, online and five-minute visible-session polling can prompt for a new build. Detection preserved the active draft. Later dismissed the prompt, a failed save blocked explicit reload and retry preserved the pending edit, preferences and IndexedDB bytes.
- Published alpha.2 and alpha.4 clients retain the old discovery code. The repository cannot control GitHub's redirect, address order or TCP timeout. A Pages mirror, smaller release description or another tag cannot redirect the fixed client endpoint. Do not replace signed assets. A different working network or later retry may help. Shipping the fix requires a separately authorized new build. The user subsequently confirmed the corrected alpha.2.1 upgrade. Alpha.5 still needs its own live test.

## Alpha.4 release procedure (historical)

The LF correction at bf7e6f6 superseded the blocked alpha.3 packaging. Alpha.4 shipped separately. The original alpha.2 could enumerate the release but failed to finish discovery on the affected network.

## Alpha.3 publication audit · 2026-12-15

[Source 7f1af8d](https://github.com/SwarupCreates/component-as-code/commit/7f1af8d9cb88d8075e510521122827cdc638c85a) reached main by fast-forward. The annotated v0.1.0-alpha.4 tag resolves to that SHA and its verified handoff. [Feature Windows](https://github.com/SwarupCreates/component-as-code/actions/runs/49485597450), [feature Pages](https://github.com/SwarupCreates/component-as-code/actions/runs/49485597293), [main Windows](https://github.com/SwarupCreates/component-as-code/actions/runs/49486776459) and [main Pages](https://github.com/SwarupCreates/component-as-code/actions/runs/49486776517) passed. Pages served alpha.3 metadata.

[Release run](https://github.com/SwarupCreates/component-as-code/actions/runs/49487457029) passed validation and packaging. Artifact 16853823362 contained a 13,131,776-byte EXE and 3,694,580-byte NSIS. Both reported alpha.3 and matched checksums. The application contained the installed alpha.2 public key. Both main CI and release revision records reported dirty=true. Cancelled at required review before signing. No signed remote artifacts, release URL, live discovery or user OTA acceptance. Do not install those files or approve this run.

[Diagnostic build](https://github.com/SwarupCreates/component-as-code/actions/runs/49488360703) identified Windows CRLF checkout followed by Tauri LF regeneration for the three tracked autogenerated command permissions. Pin only those TOML files to LF through .gitattributes. Keep every permission tracked and reject a dirty checkout before packaging and artifact upload. Existing v0.1.0-alpha.3 still identifies the original source.

### Clean build evidence · bf7e6f6395a49c9cd940569e787d1f7fefac5cf5

[Feature Windows](https://github.com/SwarupCreates/component-as-code/actions/runs/49488928233), [feature Pages](https://github.com/SwarupCreates/component-as-code/actions/runs/49488928114), [main Windows](https://github.com/SwarupCreates/component-as-code/actions/runs/49489659782) and [main Pages](https://github.com/SwarupCreates/component-as-code/actions/runs/49489659616) passed with the LF rule. Both downloaded Windows CI packages have dirty=false, matching source SHA and verified SHA-256 sums. Main CI contained a 13,131,776-byte application and 3,692,788-byte setup. Keep CI builds out of the updater channel.

The approved workflow requires the release tag to resolve to main HEAD. v0.1.0-alpha.3 still resolves to 7f1af8d. No force push or tag replacement authorized. Request approval for a subsequent prerelease version before resuming. No GitHub Release URL exists.

## Alpha.3 local candidate · 2026-12-15

APP-01A remains accepted 59/59. The user installed alpha.2 and passed [10/10 preliminary checks](overnight-review.md). The Windows per-user registration and installed EXE both report 0.1.0-alpha.2. The installed EXE contains the same public key as the local public key, Tauri configuration and alpha.3 binary. Its SHA-256 stayed unchanged throughout verification. Retain the existing key and password.

Alpha.3 is a distribution test with no project format or installation identity change. The generated NSIS script uses SemverCompare on the full version and writes DisplayVersion. Both numeric Windows resource versions are 0.1.0.0. Use the complete SemVer string for ordering. The EXE and setup report 0.1.0-alpha.3. The unique x64 application payload and per-user NSIS installer use com.swarupcreates.componentascode as before.

Local test set in C:/workspace/CAC-0.1.0-alpha.3-local/ from 675eb8359afecfba923b2c5eb123dc94ba089117 plus uncommitted edits. Do not upload the local delivery directory, which also holds previous builds. Release from a clean reviewed main SHA through the workflow.

| File | Bytes | SHA-256 or purpose |
| --- | ---: | --- |
| CAC-0.1.0-alpha.3-windows-x64.exe | 13,127,168 | 937acff30f46096f3a1c4b114f88670973037d0e24e2612ca5da5ad4b1bc4719 |
| CAC-0.1.0-alpha.3-windows-x64-setup.exe | 3,695,620 | c093408f23c6265017fd0a1ab97e923676f1233d7eae1f9ed76bd6cbf6d2278d |
| CAC-0.1.0-alpha.3-windows-x64-setup.exe.sig | 464 | Tauri signature with version |
| latest.json / latest.json.sig | 1,275 / 424 | Authenticated windows-x86_64 manifest |
| revision.json / notes.md / SHA256SUMS.txt | 143 / 504 / 206 | Source, notes and verified hashes |

Production, Pages, Windows, NSIS, actionlint, synchronization, update controller, both signed-delivery Rust tests and Chromium/WebKit Settings fixtures passed. Tauri accepted the installer in an alpha.2 package context. Altered manifest, altered bytes, wrong signed version and wrong architecture failed. Additional checks cover invalid SVG, inert notes, blocked frame scripts and direct plugin access, no web native adapter, duplicate requests, failed saves, missing assets, offline, equal and older versions.

For a storage rehearsal set CAC_QA_ALPHA2_EXE to a trusted standalone alpha.2 executable and CAC_QA_ROBOTO_FLEX_TTF to the licensed fixture before check:desktop. Reuse one disposable offline WebView2 profile across two alpha.2 launches and one alpha.3 launch. This passed with identical document SHA-256 563a37508d3a27f48f005c0d3a645d85f33f9c5d57cae669085292e322fafe3a, font ID af3955cfa08a3ab6472369401a11bd28, dark theme, shape, vector path, native text, SVG, CSS engine, two variants, click connection and moved graph node. See C:/workspace/c-profile.log and C:/workspace/c-profile/. Browser release fixtures live separately in C:/workspace/c-fixtures/. No installer ran.

Initial audit before authorization showed only github-pages. The windows-release request returned 404 and the secrets endpoint returned 401. Treat release protection and both secrets as unverified until an administrator confirms them. No published alpha.3 found. The protected job and current edits have no remote verification. No isolated Windows guest was available. After approval use the operator steps below and the live acceptance checklist. Never substitute manual installation of alpha.3 for a genuine OTA update.

## APP-01A acceptance · 2026-12-15

User manual acceptance **59/59 passed** for 0.1.0-alpha.1. Installation and launch 5/5, startup and visuals 8/8, native windows 6/6, Design 8/8, file handling 5/5, Prototype and Preview 6/6, code and downloads 7/7, persistence and offline 9/9, shutdown and uninstall 5/5. Standalone, setup, shortcut, project and font restoration, exports and repeated shutdown worked. The residual process seen in automated stress did not recur manually. Keep it under observation. Physical touch and pen remain pending.

## APP-01A Windows alpha

Use [Tauri 2](https://v2.tauri.app/start/) with the system Evergreen WebView2 runtime. One React editor serves all targets. The standard decorated window opens at 1360 × 880 logical px with a 420 × 540 minimum. The icon uses the resting paths in public/favicon.svg on a light tile. No new splash screen. The permanent reverse-domain identifier is `com.swarupcreates.componentascode`. Keep both that identifier and the `https://tauri.localhost` origin stable. Cargo supplies `0.1.0-alpha.1` from the existing 0.1.0 product line. Increment alpha numbers for test builds. Do not infer release ordering solely from Windows numeric file versions.

### Development

- Follow [Windows prerequisites](https://v2.tauri.app/start/prerequisites/). Use Node 22, npm, stable Rust with the x86_64-pc-windows-msvc target, Visual C++ x64 Build Tools, a Windows SDK and Evergreen WebView2. Run `npm ci`. Keep package-lock.json and src-tauri/Cargo.lock together. First builds need network access for dependencies and bundling tools.
- `npm run dev:desktop` reuses the CAC Vite service on 127.0.0.1:4317 or starts a temporary one. The launcher also checks the default user Cargo bin directory. Normal web dev and Pages builds remain independent.
- `npm run build:desktop` builds dist-desktop using the same Vite configuration, then runs the pinned Tauri CLI with locked Cargo resolution. Use the CLI for release builds so the custom protocol embeds all assets. The normal web output is still dist. Keep target, gen, local profiles, staging assets and installers out of Git.
- `npm run check:desktop` launches the release binary in a temporary WebView2 profile with a loopback-only diagnostic port, separate from normal use. Set CAC_QA_CAPTURE for screenshots. Never enable remote debugging in production configuration.

### Trust and storage

The [shell](../src-tauri/src/main.rs) restricts top-level navigation to the editor. It denies new windows and hands validated external HTTP(S) URLs to the OS through the Rust opener function. No opener plugin is registered in JavaScript. [Capabilities](https://v2.tauri.app/security/capabilities/) granted no commands in alpha.1. See the alpha.2 boundary below. No general file, shell or remote IPC grants. The [CSP](https://v2.tauri.app/security/csp/) restricts scripts to local assets with Tauri hashes, disallows frames, objects and forms, and allows selected providers including the public GitHub API for release discovery. The generated-code test page requires an HTTP sandbox response header and is omitted from desktop. Authored Preview uses the shared playback controller. Keep generated code out of the editor execution context.

Desktop storage belongs to the WebView2 profile. LocalStorage covers saved documents, active ID, graph, project engine, preferences and browser-compatible recovery records. Imported font bytes stay in IndexedDB. Imported SVG content travels in project data. Browser, dev and production origins are separate. No automatic migration or complete editable portable project transfer. Generated source and Starter ZIP are delivery formats. Clearing app data may lose local work. Defer file management and upgrade testing to APP-01C.

### Build and installation record · 2026-12-14

Branch `feature/firstcommit-v1.0`, base `5fbf09f` plus uncommitted R2 and APP-01A. This developer build was not published. Both files below are copied and hash-verified in `C:/workspace/CAC-0.1.0-alpha.1-x64/` with SHA256SUMS.txt. Original paths relative to src-tauri/target/release follow.

| Artifact | Bytes | SHA-256 |
| --- | ---: | --- |
| component-as-code.exe | 9,087,488 | 6EB843354801678DFD3838844F280122FAFA8CE36B7299DE55882BB979A302AB |
| bundle/nsis/Component as Code_0.1.0-alpha.1_x64-setup.exe | 2,483,226 | E2C83C620AFAF5D297C6B38C665A01FE24811E17F610E2CEB34C2B3730E75F03 |

Both are unsigned. Verify with PowerShell `Get-FileHash -Algorithm SHA256` before use. Hashes check integrity only. They cannot authenticate the publisher. Expect possible SmartScreen or unknown-publisher warnings. Keep Windows protections enabled. Run the application directly with Evergreen WebView2 installed or run the per-user setup and start Component as Code from Start. The [NSIS installer](https://v2.tauri.app/distribute/windows-installer/) uses an x86 bootstrap executable for the x64 payload. Downloading a missing WebView2 runtime requires internet access.

Build host used Node 22.17.1, npm 10.9.2, MSVC 14.29 from Build Tools 2019, SDK 10.0.19041.0, WebView2 158.0.4370.61, Rust/Cargo 1.100.1 and Tauri/CLI 2.13.1. Tauri info missed the MSVC installation. Direct tool inspection and successful linking verified it. Rust was installed user-locally without changing global PATH. The CLI initially timed out fetching NSIS. Official NSIS 3.13 and tauri-utils 0.6.1 archives were checked against Tauri's published bundler digests and placed in the user cache. Subsequent full build succeeded. The 19 desktop frontend files total 2,302,196 bytes before packaging.

Run [native smoke](../scripts/check-desktop.mjs) from the repo. For the extended checks set CAC_QA_ROBOTO_FLEX_TTF to a licensed roboto-flex.ttf fixture, CAC_QA_DOWNLOADS=1 for browser-managed test downloads, CAC_QA_CLIPBOARD=1 to replace clipboard text with source, and CAC_QA_LINK=1 to open the repository compare page in the default browser. Use a disposable test environment. WebView2 automation uses a temporary profile for both launches and closes the window normally. Set CAC_QA_CAPTURE to store captures. No test flags or profile paths ship in the app.

### Technical verification

The final release EXE ran without port 4317 and with external DNS blocked in a disposable WebView2 profile. Launch through logo landing took 2,545 ms and 2,495 ms on restart, including test attachment. The original logo, Material indicator, Library and Design rendered. The Design viewport and document both measured 1360 × 880. A 620 px window exposed hero overlap. The existing stacked hero now applies through 780 CSS px and the editor clips transient panel travel. Native resize was rechecked. Vite ignores native output to avoid editor reloads during builds.

- Created a disposable project and rectangle, edited text, imported Roboto Flex and SVG via file inputs, rejected script markup, switched to CSS, duplicated a variant, connected it and reached State 2 through Preview. Saved shapes, text, graph, engine and the local face returned after a normal window close and restart. Light, dark, custom and emulated reduced motion passed.
- Both clipboard writes reported success. Compared real WebView2 downloads to displayed TSX, JSX and SVG JSX. Starter ZIP contained the exact licensed test font bytes. OS save dialogs, cancellation, clipboard paste into a second program and file chooser UX still need manual review.
- Native IPC opener invocation was denied, the HTTP harness was absent, executable inline frame content and Blob frames were blocked. Inert srcdoc markup alone can render. The repository compare link opened in Chrome, leaving the single editor window on the app origin. This link check preceded the final layout-only rebuild. Remote font discovery, external symbols, links and hosted services may require connectivity.
- Native controls tested at 96 dpi. Rapid synchronous window manipulation with repeated screen capture twice left a process after closing. Test processes were stopped. A clean launch/close and separate maximization, restoration, minimization and restoration with state checks exited normally. Repeat manually at multiple scaling factors. Dragging, physical touch/pen, first-paint flash, other Windows hosts and installer execution remain unaccepted.
- Production and Pages builds, Library, loading, R2 entrance, export compilation and Chromium/WebKit UI-QA-R4 source, ZIP and sandbox checks passed. The dev launcher was not separately exercised. Native checks used release binaries. See [manual review](overnight-review.md) and C:/workspace/CAC-0.1.0-alpha.1-x64/evidence.zip.

## APP-01B and APP-01D · Windows x64 preview · 2026-12-15

The authoritative repository is [SwarupCreates/component-as-code](https://github.com/SwarupCreates/component-as-code). The [Windows workflow](../.github/workflows/windows.yml) runs on main, develop and feature/** pushes, PRs and manual dispatch. Ubuntu validates version agreement, web build, interaction and export checks, update tests and Cargo metadata. Windows Server 2022 builds locked x64 MSVC binaries and runs Rust tests. Node caches npm downloads and Rust restores registry, Git and target caches keyed by Cargo.lock and SHA. Newer CI runs cancel superseded work. The existing [Pages deployment](../.github/workflows/pages.yml) is reserved for stable main.

The [feature run at 675eb83](https://github.com/SwarupCreates/component-as-code/actions/runs/49382087890) passed validate and package, skipped publish and produced CAC-0.1.0-alpha.2-windows-x64-alpha-ci-675eb8359afe. Download the artifact under Actions within 14 days. The updated workflow with Rust tests has only local verification. CI builds suppress native update prompts. The upload contains standalone EXE, per-user setup, SHA256SUMS.txt, notes.md and revision.json with full SHA, channel, build kind and dirty flag. Generated outputs stay ignored. Local files in delivery/ are dirty-tree test builds. Never promote them as a clean release.

### Version and trust

package.json owns SemVer. Tauri reads it directly. [Distribution validation](../scripts/distribution.mjs) checks the lockfiles, Cargo version, bundle identity and changelog. Use v-prefixed tags, numbered alpha, beta and rc prereleases and bare stable versions. Alpha may advance to beta, rc or stable. Later tracks exclude earlier ones. Legacy canary tags remain excluded. Use numbered nightly tags for opt-in builds. Discover up to 30 recent public releases including prereleases through the GitHub API. Draft, malformed, equal and older versions cannot initiate installation. Notes render as text. A compatible tag alone cannot activate native notifications.

The [native adapter](../src/nativeUpdates.ts) loads only in updater-enabled desktop builds. The main window has version read and three dedicated commands. No raw plugin, arbitrary URL, filesystem or shell grants. The [Rust boundary](../src-tauri/src/updates.rs) checks current runtime version, OS, architecture, channel, HTTPS repository/tag and exact asset name. It verifies latest.json.sig over the bounded manifest and compares the [Tauri updater](https://v2.tauri.app/plugin/updater/) response against it. A single in-memory pending package binds the operation. The public key and requireSignedVersion are embedded. The plugin checks installer bytes and signed version before installation. Updater signatures do not establish Windows Authenticode publisher identity.

After startup, one check runs without blocking editing. Manual checking is in Settings. Update now starts download after a save check. Install and restart requires another successful save, locks editing and hands the verified bytes to passive NSIS with restart enabled. The next launch reads the actual installed version and reopens the same WebView2 origin and profile. A closed banner does not record success. Release discovery failure leaves the editor usable. There is no automatic rollback. Back up the disposable test profile before upgrading.

### Authorized release configuration · 2026-12-15

The windows-release environment now restricts deployments to main only. Direct tag deployments are excluded. The dispatcher checks the requested tag against main HEAD. GitHub requires SwarupCreates to approve the deployment and disallows administrator bypass. Only one eligible collaborator exists, so self-review remains possible. Add a second trusted reviewer and enable self-review prevention when available. Both named environment secrets were configured through GitHub CLI stdin and their names verified. Only the protected publish job has contents write. Do not recreate the secrets for routine releases.

### Operator steps after explicit approval only

1. Preserve the existing encrypted key outside the checkout. Keep independent protected backups of the encrypted key and its password in approved secure storage. The local DPAPI file is bound to the Windows account. Verify recovery against the embedded public key before distribution. Losing that signing identity can require another manual installation. Never put private material in Vite variables, history, screenshots or CI artifacts.
2. In repository Settings → Environments create windows-release, require a trusted reviewer, prevent self-approval and restrict deployments to main. Install and authenticate GitHub CLI on the owning Windows account. Use the following PowerShell pipelines only after authorization. They pass values on stdin.

```powershell
$vault = Join-Path $HOME '.tauri/cac-updates'
Get-Content -Raw "$vault/cac.key" | gh secret set TAURI_SIGNING_PRIVATE_KEY --env windows-release --repo SwarupCreates/component-as-code
$protected = Get-Content "$vault/password.dpapi" | ConvertTo-SecureString
[PSCredential]::new('local',$protected).GetNetworkCredential().Password | gh secret set TAURI_SIGNING_PRIVATE_KEY_PASSWORD --env windows-release --repo SwarupCreates/component-as-code
```

3. Use the [release checklist](release-process.md) with the approved new version. Leave existing environment secrets intact. Never reuse alpha.3.
4. Verify the live offer in a disposable guest running the prior published version. Record results in [manual acceptance](overnight-review.md).

### Local evidence

Production, Pages, desktop, actionlint on both workflows, check:updates, check:interactions, check:exports, check:personalize and loading checks passed. Run node scripts/check-settings-browser.mjs for Chromium and WebKit web and simulated-native controls. check:desktop passed offline in disposable WebView2 with font and download options. Use node scripts/distribution.mjs collect after building. With signing environment supplied securely, node scripts/distribution.mjs sign creates detached signatures. Run cargo test --release --locked --manifest-path src-tauri/Cargo.toml --features tauri/custom-protocol -- --include-ignored on Windows with local signed assets. Both tests passed including Tauri restore_update and verify against an older package context, tampering and version mismatch. There was no live download or in-place upgrade. The local screenshots under C:/workspace/b-evidence distinguish native-settings from simulated *-fixture images.

## Original compatibility checklist

- [Project storage](../src/playground/storage.ts) uses origin-scoped localStorage. [Font storage](../src/playground/localFontStore.ts) uses the cac-local-fonts IndexedDB database. Do not assume WebView2 shares the browser profile. Check stable origins, relaunch, upgrade persistence and missing font recovery. Preserve licensed byte inclusion and validation.
- [ExportModal](../src/playground/ExportModal.tsx) and layer duplication use navigator.clipboard. Verify permissions, user gestures and existing fallbacks. [Starter ZIP](../src/playground/starterZip.ts) builds bytes in memory and uses Blob URLs and anchor downloads. Verify save dialogs, cancellation, filenames and ZIP extraction under Windows.
- HTTP(S) actions use window.open with noopener and noreferrer. Evaluate validated external dispatch through a restricted adapter. Avoid general shell access and keep untrusted content outside the privileged WebView.
- [Routing](../src/main.tsx) uses location.hash. Check deep links, BASE_URL font and catalog paths, dynamic engine chunks and bundled icons with networking disabled. Remote fonts and external destinations can still require the network.
- [The generated-code harness](../src/preview/) relies on HTTP sandbox headers, CSP, opaque origin, validated messages, Blob modules and checked font bytes. A native protocol needs equivalent isolation before enabling this harness. Keep privileged APIs out of generated code.

## Loading in future native shells

Reuse the existing early palette initialization, bundled favicon mask, local SVG/CSS indicators, matchMedia preference and AbortController lifecycle. Integrate native readiness into one startup gate, without a second timed splash. Test actual WebView2, WKWebView and Android WebView motion, masking, first paint and download permissions during packaging. Browser verification does not establish native behavior.
