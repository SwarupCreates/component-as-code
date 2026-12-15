# Run Component as Code

## Web

[Open the editor](https://swarupcreates.github.io/component-as-code/) in a modern browser. Keep site storage enabled. Use the same browser profile and origin to resume projects. When a new deployment is detected, choose reload when ready. Resolve any save failure first. Web builds have no Windows installation controls.

## Windows x64

Open the [v0.1.0 early-access release](https://github.com/SwarupCreates/component-as-code/releases/tag/v0.1.0). Download the x64 setup EXE or the standalone EXE. Compare `Get-FileHash -Algorithm SHA256 -LiteralPath <downloaded-file>` with SHA256SUMS.txt from that release. Stop on mismatch. Windows may report an unknown publisher. Follow local security policy.

Run setup for your user account. Setup can download WebView2 if missing. The standalone EXE requires the runtime separately. Use the installed app for OTA tests. Desktop data is separate from browser storage.

Open Personalize → Settings → Check for updates. Choose Update now, wait for verification, then Install and restart. Confirm the full version and your projects and fonts. Alpha.5 can upgrade directly to 0.1.0. If an older alpha.4 installation times out, retry later or on a different network. If it keeps failing, verify the official current installer and run it over the existing installation under the same account. Back up local data first. Do not uninstall or clear WebView storage. This is a one-time fallback for the old client.
