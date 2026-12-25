<img src="public/favicon.svg" width="64" alt="CAC">

# Component as Code

## Test CAC on your device

[Download the experimental Nightly.9 release](https://github.com/SwarupCreates/component-as-code/releases/tag/v0.2.0-nightly.9) or [try the web editor](https://swarupcreates.github.io/component-as-code/). These are GitHub downloads. CAC is not listed on Google Play or the App Store. Back up important work before testing.

| Device | Choose under Assets | Next step |
| --- | --- | --- |
| Windows x64 | Windows x64 setup EXE | Run the installer. Choose the other EXE for a portable copy. |
| Android tablet | ARM64 APK | Open the download, allow that source if prompted and confirm installation. |
| Android emulator | x86_64 APK | Drag onto a running x86_64 emulator or use adb install -r with the APK path. |
| iPadOS 16+ | Unsigned iPad IPA | [Sign it personally](https://github.com/SwarupCreates/component-as-code/blob/feature/firstcommit-v1.0/docs/ipados.md) before installing. No iPhone build. |

For updates keep the same app installed. Use Settings on Windows, install a newer matching Android APK over the old one, or sign a newer IPA with the same Apple team and identifier. Nightly.9 mobile updates are manual. Never send anyone your password or signing key.

[Report a bug](https://github.com/SwarupCreates/component-as-code/issues/new) with CAC version, device, OS, orientation, steps, expected and actual result. Attach a small nonprivate example if possible.

Design a component, connect its states and export the interaction as React code.

[**Launch Web App**](https://swarupcreates.github.io/component-as-code/) Â· [**Download for Windows**](#download-for-windows) Â· [Release history](CHANGELOG.md)

[![Windows](https://github.com/SwarupCreates/component-as-code/actions/workflows/windows.yml/badge.svg?branch=main)](https://github.com/SwarupCreates/component-as-code/actions/workflows/windows.yml)
[![Coordinated release](https://github.com/SwarupCreates/component-as-code/actions/workflows/windows.yml/badge.svg?event=workflow_dispatch)](https://github.com/SwarupCreates/component-as-code/actions/workflows/windows.yml)
[![Latest regular release](https://img.shields.io/github/v/release/SwarupCreates/component-as-code)](https://github.com/SwarupCreates/component-as-code/releases/latest)

![Component Library in the Windows app](docs/images/library.png)

- **Design** with shapes, SVGs, Material Symbols, rich text and local fonts. Projects stay in your browser or desktop profile.
- **Prototype** interactions between variants and preview timing on the canvas.
- **Export** TSX or JSX with Framer Motion, Anime.js or CSS. Copy the source or download a starter ZIP.

![A click interaction connecting two variants in Prototype](docs/images/graph.png)

## Download for Windows

Stable is the default and the only channel eligible for Latest. Each major verified feature milestone requires a protected [Nightly prerelease](https://github.com/SwarupCreates/component-as-code/releases) and may still await manual review. v0.1.0 has no channel selector. To try Nightly once published, back up your work and deliberately install the Nightly setup from Releases. In channel-aware Windows builds choose **Settings â†’ Nightly** for further previews. Selecting Stable waits for a higher regular version without downgrading. Both builds share your Windows profile.

[Windows x64 installer](https://github.com/SwarupCreates/component-as-code/releases/download/v0.1.0/CAC-0.1.0-windows-x64-setup.exe) Â· [Standalone EXE](https://github.com/SwarupCreates/component-as-code/releases/download/v0.1.0/CAC-0.1.0-windows-x64.exe) Â· [Checksums and release notes](https://github.com/SwarupCreates/component-as-code/releases/tag/v0.1.0)

**v0.1.0** is our first regular public early-access release. Verify the checksum and run setup for your Windows account. WebView2 is required. See the [installation guide](docs/installation.md) for signed updates from alpha.5.

The web app runs in modern browsers. Windows x64 is the current native target. macOS, Android, an installable web app and experimental Apple mobile builds are planned.

## Contribute

Read the [contributor guide](CONTRIBUTING.md), [security policy](SECURITY.md) and [release checklist](docs/release-process.md). See [third-party notices](THIRD_PARTY_NOTICES.md) for bundled assets.

## Run locally

On Windows, double-click [Start-Component-as-Code.cmd](Start-Component-as-Code.cmd) to start the server and open the browser. If Component as Code is already running on port 4317, the launcher opens it in the browser. Keep the server terminal open while reviewing. To start from a terminal instead, use Node 22.12 or later and run each command on its own line:

```sh
npm ci
npm run dev
```

Open [Component as Code on localhost](http://127.0.0.1:4317/). Use `npm run build` for strict type checking and a production build. The support page accepts an optional HTTPS donation address through `VITE_SUPPORT_URL` in `.env.local`. Restart Vite after changing it.

## Deploy to GitHub Pages

The GitHub Actions workflow builds the app into `dist/` with the `/component-as-code/` base path, then publishes that artifact. In the repository's **Settings â†’ Pages**, set **Build and deployment â†’ Source** to **GitHub Actions**. The primary site follows the latest verified desktop release, including Nightly. Open Settings to select Stable or Nightly. Your choice is remembered. Switching saves the current project first. Projects and local fonts are separate across web channels. Previously saved web projects remain in Nightly. The Library links to the Windows installer matching the active build, with GitHub Releases as fallback. Save and reload when ready. Desktop updates still default to Stable. See [coordinated distribution](docs/distribution.md).

## Check exports

Run `npm run check:exports` for the generator, SVG IDs and ZIP contents. For the browser acceptance checks, install WebKit once with `npx playwright-core install webkit`, then run `npm run build` and `npm run check:browser`. The browser check serves the built site on a temporary loopback port.

## Host the standalone preview

Vite supplies the required response headers in development and with `npm run preview`. On a static host, serve `dist/export-preview.html` at `/export-preview.html` with these HTTP headers on that file alone.

```http
Content-Security-Policy: sandbox allow-scripts; frame-ancestors 'none'; form-action 'none'; base-uri 'none'
Referrer-Policy: no-referrer
X-Content-Type-Options: nosniff
```

Keep the page's embedded content policy and bundled script together. The browser verifies the script hash. The internal export verification fixture uses the opaque origin and a one-time message channel. The user-facing playback surface is **Playground Preview**. A host that cannot set response headers can still serve the editor, file downloads and ZIPs.

| To find | Read |
| --- | --- |
| Current state, verified work, open questions, and where to resume | [Project handoff](handoff.md) |
| Sam's journey, planned features, and delivery sequence | [Product story and plan](docs/product.md) |
| Typography, icons, theming, and first-screen brief | [Design guidelines](docs/design.md) |
| Contributor instructions and the push/release handoff procedure | [AGENTS.md](AGENTS.md) |

The project uses the [MIT license](LICENSE). The bundled Material 3 reference retains its [upstream license](skills/material-3/LICENSE).

## Experimental tablet builds

See [Android installation](docs/android.md) and [personal iPad signing](docs/ipados.md). These builds bundle the editor for offline use. No mobile OTA or App Store release is available.
