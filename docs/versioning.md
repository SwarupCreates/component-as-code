# Version policy

Use SemVer. Edit `package.json` first. Sync both npm lock entries, the Rust package and its Cargo lock entry, and the first CHANGELOG section. Tauri reads the package version. Verify the frontend, Windows product version, NSIS filename, tag, notes and signed metadata agree using the [release process](release-process.md).

| Example | Audience and promotion |
| --- | --- |
| 0.1.0-canary.1 | Experimental builds only. Informational in Settings. Excluded from signed publication and automatic updates. |
| 0.1.0-alpha.5 | Early testers. Eligible for newer alpha, beta, rc or regular builds. |
| 0.1.0-beta.1 | Wider testing. Eligible for newer beta, rc or regular builds. |
| 0.1.0-rc.1 | Release validation. Eligible for newer rc or regular builds. |
| 0.1.0 | First regular public early access. Regular updates only. |
| 0.1.1 | Compatible fixes on the same regular track. |

Compare full SemVer, including numeric prerelease fields. Only offer a strictly higher compatible version with complete signed delivery. Keep the app ID, WebView origin and public key unchanged. A verified 0.1.0 outranks its prereleases, so alpha users can upgrade directly. Test that path before promotion.

Keep alpha.4 classified as a prerelease. After alpha.5 acceptance and explicit approval, prepare a separate v0.1.0 release with its own validated revision and tag. Publish without the prerelease flag, verify GitHub marks it Latest and check the repository sidebar has Releases enabled under About. Confirm visibility signed out. Tags alone do not provide this release page.
