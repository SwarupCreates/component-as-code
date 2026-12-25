# iPadOS personal build

## Nightly.10 candidate only

The unpublished device IPA from run 51824876898 has SHA-256 e7ee83524f446f17bdf5c0b650c6e525a29e26198677cdbe05f5ee53d17c6234. Build 200010 passed simulator startup. The local CAC-Nightly10-unpublished-renewal.zip contains the unsigned IPA and pinned paired-PC helper. No personal provisioning, device installation or renewal was performed. Use Nightly.9 below for public access.

## APP-IPAD-02 · Nightly.9 renewal

1. Download [the compiled, unsigned IPA](https://github.com/SwarupCreates/component-as-code/releases/download/v0.2.0-nightly.9/CAC-0.2.0-nightly.9-ipad-unsigned.ipa). Its SHA-256 is 4f715b498cbf894e1aa8265a1d01b286b4c3e7caf20564ff6b8706c3278e5b62. It cannot launch until personally signed and installed.
2. Back up exports. On a supported computer set up [xtool](https://xtool.sh/), connect and trust your unlocked iPad, sign in privately with xtool auth login, select your personal team and run `xtool install --usb CAC-0.2.0-nightly.9-ipad-unsigned.ipa`. This signs locally and installs. Enable Developer Mode, restart and confirm. Trust only your developer entry in Settings → General → VPN & Device Management.
3. The original Windows setup uses Apple Mobile Device Service, Windows Python 3.13 at C:/Python313, WSL Ubuntu, Python 3, libimobiledevice tools and xtool 1.26 at ~/.local/bin/xtool. Use the [paired-PC helper](../scripts/ipad-renewal) with both files together. In PowerShell 7 run `./Renew-CAC.ps1 -CheckOnly` then `./Renew-CAC.ps1`. It retrieves the public IPA when absent, pins its hash, checks pairing and saved login, then requires INSTALL. Never attach USB to WSL with this bridge.
4. Renew before expiry (usually seven days on a free team). If expired, sign and install over the existing app. Keep the same account, team, XTL prefix and bundle identity. For a newer version use its verified IPA with the same team. Do not run the pinned helper over a newer build. A different identifier can create separate empty storage. Verify existing projects and imported fonts before further edits.

Nightly.9 metadata, arm64 executable and unsigned structure verified. Personal installation and launch were demonstrated on f993259 only. The device was unavailable at renewal preflight. Expired-profile recovery, Nightly.9 physical upgrade and data retention remain unconfirmed. The following older trial kit is historical only.

## Installing the public iPad testing build

Use the unsigned iPad IPA from the [Nightly release](https://github.com/SwarupCreates/component-as-code/releases/tag/v0.2.0-nightly.9) when available. Check its SHA-256 against MOBILE-SHA256SUMS.txt. Requires iPadOS 16 or newer. This build does not target iPhone. Sign it locally with your own Apple account and a personal provisioning tool such as xtool. Enable Developer Mode and trust only your own developer identity. Keep the same signing identity for renewals and export important projects first. Free provisioning generally requires renewal every seven days. Never send credentials or codes to the project.

## Maintainer trial history


Physical iPad launch PASS (user confirmed). The original 8a4e60a build and HTML-only trials stayed white, including a static marker. The native rebuild reads the entry directly from Bundle, normalizes both asset paths and keeps the private origin. This isolates the failure to the startup path without proving the precise failed guard. [Temporary build f993259](https://github.com/SwarupCreates/component-as-code/actions/runs/51624677441) passed unsigned IPA checksum, clean revision, bundle identity and CSP hash checks. xtool installed it in place. The simulator launch assertion passed and the screenshot showed the component library. User reported normal operation after the offline reopen and saved-shape smoke check. Full physical regression remains pending for rotation, gestures, Pencil, inspector, keyboard, file round trips, font persistence, Preview and export. Use mobile-output/CAC-iPad-f993259-renewal.zip for renewal. Hold Nightly.8 distribution. Never substitute this trial for the frozen tag or distribute the old iPad build.

## Renew the installed copy on this Windows PC

Use mobile-output/CAC-iPad-f993259-renewal.zip only. Unsigned IPA SHA-256 2c3b78f8d467d2ae6071e1890301271e9492351a34918a3631df9af57e8abff3. The original renewal archive restores the blank build.

Historically the 8a4e60a IPA was personally signed by xtool 1.26 and installed on the physical iPad. The device reported Component as Code 0.2.0 under its personal XTL-prefixed identifier. No provisioned IPA was uploaded. This is separate from the staged 9eae2c9 candidate.

Keep the local mobile-output/ipad-f993 directory together. In PowerShell 7 from the repository root with the same Windows and Ubuntu user, connect only the original unlocked iPad to **Windows**. Trust the PC. Leave usbipd detached. Keep Apple Mobile Device Service running. Run:

```powershell
./mobile-output/ipad-f993/Renew-CAC.ps1 -CheckOnly
./mobile-output/ipad-f993/Renew-CAC.ps1
```

The first command passed on the connected device. The second repeats the same xtool command as the initial install and has not yet been tested as a renewal. The wrapper checks the f993259 IPA hash, paired iPad and saved login. If authentication expires, sign in privately in Ubuntu with the same Apple Account and Personal Team. Never revoke certificates or remove the existing app to renew. Back up work and repeat before seven days expire. Verify projects, settings and fonts afterward.

The helper uses WSL Python 3 and Windows Python 3.13 at C:/Python313. Each invocation creates a temporary user-only Unix socket and pipes xtool traffic to Apple's local Windows service at 127.0.0.1 port 27015. It creates no TCP listener. If the helper folder is absent, restore it from the local renewal archive. For a verified newer build invoke python3 apple-local.py ~/.local/bin/xtool install --usb PATH_TO_NEW_IPA from Ubuntu in that folder after checking the new published checksum. Preserve the same account and input bundle identifier.

## First launch

If the iPad shows Untrusted Developer, connect to the internet and open Settings → General → VPN & Device Management → Developer App. Select the Apple Development entry for the same personal account. Verify Component as Code appears there before choosing Trust or Allow & Restart. Complete prompts on the device. Do not trust an unfamiliar profile. Separately enable Developer Mode under Settings → Privacy & Security and confirm Turn On after restart. If the toggle is hidden, the tested helper can reveal it with python3 apple-local.py idevicedevmodectl reveal from the renewal folder in Ubuntu. It cannot approve trust. Managed restrictions must be resolved with the administrator. Once verified, launch once online before testing airplane mode.

## Initial setup and USB troubleshooting

Direct usbipd-win passthrough paired, but the upload stalled twice with 65536 bytes exceeding a 65535-byte device limit. Use the Windows service method above for actual installation. The following records the initial setup for diagnosis.

The current Nightly.8 candidate lives under mobile-output/9eae2c9c9c621e467527b3a0d2a30116cf07bc2a/delivery. Use MOBILE-SHA256SUMS.txt for that folder. The original installation command below still refers to the previously requested IPA. Do not install both to test first launch.

The verified original is mobile-output/8a4e60a9ca0965aa2f742532c0a5abaff2e5b4e9/ipad/CAC-0.2.0-nightly.8-ipad-unsigned.ipa. Check Get-FileHash against SHA256SUMS in that folder. Keep the original unsigned. No Swift SDK is required for the prebuilt IPA path. Windows has usbipd-win 5.3.0. Ubuntu WSL2 has usbmuxd, libimobiledevice-utils, usbutils and the checksum-verified xtool 1.26.0 x86_64 AppImage extracted under ~/.local/opt/cac-xtool-1.26 with ~/.local/bin/xtool pointing at AppRun.

1. Connect just the iPad via USB, unlock it and trust this PC. An iPhone cannot run this device-family-2 build. Keep Ubuntu running. In PowerShell use usbipd list. Verify the current bus ID against the iPad before every attach. In elevated PowerShell run usbipd bind --busid BUSID once per device. In normal PowerShell run usbipd attach --wsl --busid BUSID. The device temporarily leaves Windows. Never redirect a tethered phone.
2. In Ubuntu run sudo systemctl start usbmuxd, then idevicepair pair. Accept Trust on the iPad and repeat if needed. Run idevicepair validate and ~/.local/bin/xtool devices --usb --no-wait. Confirm exactly one iPad. If it disappears check lsusb, unlock, reconnect and reattach. Pairing records stay local.
3. In your own private Ubuntu terminal run ~/.local/bin/xtool auth login --mode password. Enter Apple credentials and any verification code interactively only. Use the same free Personal Team and check ~/.local/bin/xtool auth status privately. Never send terminal credentials to anyone. Do not revoke existing certificates without checking which apps use them.
4. Run ~/.local/bin/xtool install --usb "/mnt/c/Users/srpcr/Desktop/Codespace/component-as-code/mobile-output/8a4e60a9ca0965aa2f742532c0a5abaff2e5b4e9/ipad/CAC-0.2.0-nightly.8-ipad-unsigned.ipa". xtool manages the personal development certificate, device profile, signing and installation. Stop on certificate replacement or account-limit prompts. The authorized personal XTL prefix is account-derived. Retain the same Apple account, team, xtool identity and original com.swarupcreates.componentascode input ID. Changing signing paths can create a second container.
5. Enable Settings → Privacy & Security → Developer Mode, restart and confirm if requested. Trust the personal developer under General → VPN & Device Management if required. Launch from the iPad home screen. After reboot reattach USB if needed. Detach with usbipd detach --busid BUSID in PowerShell. Use usbipd unbind --busid BUSID as administrator to undo sharing.
6. Before seven days expire, back up important exports, reconnect, validate pairing, check authentication and repeat the install command with the same IPA or verified newer unsigned build. Never uninstall to renew. Confirm artwork and local fonts survive. Verify the [tablet checklist](mobile-architecture.md) on the physical iPad including Apple Pencil and airplane mode. Personal signing and installation are pending until confirmed.

See [xtool installation](https://xtool.sh/documentation/xtool/installation-linux/) and [Microsoft USB passthrough](https://learn.microsoft.com/windows/wsl/connect-usb).

Use the unsigned GitHub Mobile packaging artifact only for inspection or legitimate personal signing. The ZIP from Actions contains the IPA, SHA256SUMS and revision.json. Run shasum -a 256 -c SHA256SUMS, unzip -l the IPA and expect Payload/CAC.app, arm64 CAC, Info.plist and Web/index.html. No embedded.mobileprovision or Apple signature is provided. An unsigned IPA cannot be installed directly.

## Physical connection evidence and recovery

Windows identified the physical iPad, Ubuntu recognized the USB device and idevicepair validate succeeded on reconnect. xtool detected one device. Developer Mode reported disabled. If attach reports device busy, finish any active sync, temporarily stop Apple Mobile Device Service in elevated PowerShell, attach the iPad, then immediately restart the service. Confirm the service is running. Never attach a phone in its place.

Apple authentication previously failed with environment mismatch -29004. After the authorized reset a login reached two-factor verification and the connection reset before a session was saved. See [xtool issue 549](https://github.com/xtool-org/xtool/issues/549). The approved xtool auth logout --reset-2fa operation cleared only the local xtool authentication device record. It does not disable account protection. Do not repeat it routinely. Never bypass verification, change Apple trust settings or revoke a certificate to resolve a login error. Check the [upstream issue](https://github.com/xtool-org/xtool/issues/556). One ordinary retry after that reset successfully saved the session. Signing and installation succeeded through the Windows service.

## Build and run on a Mac

1. Check out the recorded revision. The Intel runner compiled the device target using Xcode 16.4. Install Xcode with the iOS SDK and device support, open it once and complete setup. CI verifies the XcodeGen 2.49.1 archive against its pinned SHA-256. Install Node 22 and XcodeGen (brew install node@22 xcodegen and add Node to PATH).
2. Run npm ci then bash scripts/ipad.sh from the root. The script prints a temporary CAC.xcodeproj path and writes mobile-output/ipad/CAC-<version>-ipad-unsigned.ipa. Open the printed project in Xcode before temporary files expire. Regenerate for each update. Do not edit the generated Web folder.
3. Add your Apple Account in Xcode Settings → Accounts locally. Connect and unlock the iPad, trust the Mac, enable Developer Mode under Privacy & Security if prompted and confirm the restart. Select CAC target → Signing & Capabilities → Automatically manage signing → your Personal Team. If the default bundle ID is unavailable choose a unique personal reverse-domain ID. Keep that exact ID and team for every reinstall. Set the marketing version to the numeric release and build number to the Nightly counter.
4. Select the connected iPad as destination and press Run. Trust the developer profile in Settings → General → VPN & Device Management if requested. Launch offline and test saving, importing and sharing. Repeat Run before the [free Personal Team profile expires after seven days](https://developer.apple.com/help/account/basics/about-your-developer-account/). Back up exports first and avoid deleting the app. A team or bundle ID change can create a new empty container.
5. If Xcode cannot provision, resolve device trust, account limits or SDK compatibility locally. Never upload credentials or provisioned bundles to public CI. Windows alone in the audited setup lacks a paired iPad, WSL USB forwarding and an Apple SDK. The Mac procedure signs a rebuild from the same source. Prefer the WSL path above for the existing IPA.
