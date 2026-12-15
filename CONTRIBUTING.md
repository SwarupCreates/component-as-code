# Contributing

Read [AGENTS.md](AGENTS.md) and the [handoff](handoff.md). Use Node 22.17.1, run `npm ci` and `npm run dev`, and keep changes focused. Preserve existing projects, the shared React editor and preview isolation. Keep native code behind platform adapters.

Run `npm run build` and relevant focused checks. For export changes run `npm run check:exports`. For Settings run `npm run check:updates` and `node scripts/check-settings-browser.mjs` with Chrome and Playwright WebKit installed. Include results, remaining manual checks and screenshots for visual changes in the pull request. Refresh the handoff before pushing.

Exclude generated binaries, secrets and user data. Follow [security reporting](SECURITY.md) for vulnerabilities and the [release process](docs/release-process.md) for distribution.
