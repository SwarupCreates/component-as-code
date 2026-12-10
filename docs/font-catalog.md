# Font catalog

## Local fonts

Choose **Fonts → Local fonts → Import custom font** to import selected TTF, OTF, WOFF or WOFF2 files. CAC validates the file signature, bounds and browser `FontFace` decoding before saving. SFNT and WOFF supply internal family, version, subfamily, script declarations, style, weight, PostScript name, license notice, and variable axes and instances where present. WOFF2 table inspection uses the browser's Brotli decoder. If the browser lacks that decoder, the font can render and persist under a filename label and the editor marks its metadata unavailable. Use the original TTF or OTF for axis editing in that browser.

IndexedDB stores binary bytes and validated metadata per browser origin. A deterministic content fingerprint identifies the file, and duplicate imports also compare the bytes before reusing the identity. Documents store only an asset reference and typography metadata. Each identity gets a separate `CAC Local` family alias, so two versions or Google and local faces with matching family names can coexist. Multiple imported static weights and styles are selectable from the variant menu. Variable editing uses the same authored renderer and inspector as Google Fonts.

**Hide from Local fonts** removes a face from browsing while preserving its bytes for existing projects. Re-importing the same file makes it visible again. If an asset is absent, the project keeps its typography settings, displays a missing-font notice and renders a fallback. Re-import the original file to recover it. IndexedDB does not sync between devices or browser origins.

### Preview and export

The isolated Standalone Preview gets up to eight referenced local faces and 32 MB through its existing one-time MessagePort. It checks the asset identifiers, descriptors, signatures and byte bounds before browser registration. No network access or CSP exception is needed. Unavailable or rejected fonts fall back. Hosted Google Font delivery remains subject to the existing preview isolation.

TSX and JSX preserve stable aliases and variation settings. Starter ZIPs create `public/fonts/fonts.css` and `public/fonts/manifest.json` with safe relative paths. The default export carries no font binary. Supply the licensed originals at the manifest paths or explicitly authorize inclusion in the Export dialog. CAC skips unavailable files and files with restricted embedding or unreadable licensing metadata. The inclusion control is an authorization from the user, not a license determination. Keep the original license and any required notices with redistributed files. Font import, preview transfer and ZIP creation run on-device.

## Authored face verification

The application uses `CAC Interface Sans` for chrome. A selected variable face loads on demand, first from a same-origin `fonts/authored-<family-slug>[-italic].ttf`, then from the official Google Fonts OFL repository. Known asset paths avoid a discovery request. Other catalog variable families can resolve a full binary through repository directory discovery. Repository naming, rate limits and network access still affect coverage. The loader checks the internal family/style identity, variation outline table and `fvar` ranges before registering a separate authored face. The interface WOFF2 remains a separately registered Google Sans Flex Latin fallback with only `wght` and `opsz`.

Fallback CSS2 faces and catalog metadata do not qualify as verified variable assets in Type settings. The panel preserves stored coordinates and offers retry. It uses the delivered binary's named instances and places its hidden axes under Parametric axes. Exported source and Starter ZIPs retain public family names, CSS2 requests and variation coordinates. The exported typography depends on the delivered asset. The standalone preview CSP still blocks external stylesheet and font loading, so it may use a system face. 7R.3B adds isolated byte delivery for user-imported faces. Google-hosted faces remain subject to the original CSP.

Run `node scripts/check-variable-font-rendering.mjs --local` with `CAC_QA_GOOGLE_FLEX_TTF`, `CAC_QA_ROBOTO_FLEX_TTF`, and optional `CAC_QA_JOSEFIN_TTF` pointing directly to the reference files. The fixture serves those exact bytes through the app's same-origin font routes and blocks remote requests. It creates actual text layers and compares glyphs, including Width metrics with unchanged layer transform. `--live` is the separate network gate. To serve binaries in a deployment, use the same-origin filename convention and retain the release licenses. No full TTFs are shipped by R4.

### Release binaries verified

Verification reads the supplied `Google_Sans_Flex.zip` and `roboto-flex-fonts.zip` and serves their variable TTFs directly to the browser fixtures. The Google Sans Flex archive includes `OFL.txt`. Roboto Flex has no separate license file in the supplied archive, and its TTF embeds a SIL Open Font License 1.1 notice. The original archives and extracted license were preserved. Josefin Sans is a separate generic-loader check using the installed Windows TTF. The full `fvar` named coordinates and `STAT` names are recorded in the evidence metadata.

| Internal family / style | Version | SHA-256 | `fvar` axes / named instances | `STAT` axes / named values |
| --- | --- | --- | --- | --- |
| Google Sans Flex / Regular | 5.000, `cedf1e9` | `da64fec0bd5dc8332f0bc052d88975ed0f252813b45b7d94530882a24e5bbdcb` | 5 / 18 | 5 / 44 |
| Roboto Flex / Regular | 3.200, gftools 0.9.32 | `a55c1e67f6dcf27f2bb71dc3e4c03d3abcbc5054411aac943b2f94985195825e` | 13 / 20 | 13 / 47 |
| Josefin Sans / Thin | 2.001 | `cb91649160aa555cb3debe054a597466c8a06fef81952b31f2e58ff3d6d01989` | 1 / 7 | 2 / 8 |

| Axis | Google Sans Flex min / default / max | Roboto Flex min / default / max |
| --- | --- | --- |
| Weight `wght` | 1 / 400 / 1000 | 100 / 400 / 1000 |
| Width `wdth` | 25 / 100 / 151 | 25 / 100 / 151 |
| Optical Size `opsz` | 1 / 18 / 144 | 8 / 14 / 144 |
| Grade `GRAD` | — | −200 / 0 / 150 |
| Slant `slnt` | −10 / 0 / 0 | −10 / 0 / 0 |
| Roundness `ROND` | 0 / 0 / 100 | — |
| `XTRA` | — | 323 / 468 / 603 |
| `XOPQ` | — | 27 / 96 / 175 |
| `YOPQ` | — | 25 / 79 / 135 |
| `YTLC` | — | 416 / 514 / 570 |
| `YTUC` | — | 528 / 712 / 760 |
| `YTAS` | — | 649 / 750 / 854 |
| `YTDE` | — | −305 / −203 / −98 |
| `YTFI` | — | 560 / 738 / 788 |

Josefin Sans has `wght` 100 / 100 / 700. Its `STAT` table also describes style, and this face has only one `fvar` axis. Earlier checks used installed Google Sans Flex 4.005 and Roboto Flex 3.100. The older Google Sans Flex binary exposes Grade and starts Optical Size at 6. The supplied 5.000 release has five axes, matching the catalog record.

## Existing asset browser

[Material Symbols](../src/playground/materialSymbols.ts) starts with bundled popular names and a few editable starter SVGs. It loads Google's codepoints file on demand, caches the names and shares its in-flight request. Search normalizes names, ranks exact and prefix matches, and augments the in-memory list with Iconify search. The [selection dialog](../src/playground/IconsModal.tsx) debounces queries, cancels outdated searches, and shows up to 60 results. Its controls choose Outlined, Rounded or Sharp and the fill style. The catalog has no category filter or pagination, and the full name list is fetched at runtime instead of emitted by Vite.

The icon browser loads each displayed SVG from Google's CDN with an Iconify fallback. It deduplicates requests and caches successful geometry by name, family and fill, inserting the selected paths as editable artwork. The shipped family specimens and the separate interface ligature subset work offline. Broad icon search and accurate variants outside the built-in examples depend on network access.

The font picker reuses the same separation of names and assets, curated opening choices, exact and prefix ranking, shared in-flight requests, and compact accessible controls. Font search runs against a single in-memory directory and paginates at 24 rows. Script filtering reads source subsets. Fonts use a distinct CSS2 stylesheet for each needed family and style rather than per-row editable SVG geometry. The font picker requests only visible specimens. The authored font loads independently in the editor. CAC sends the public family and CSS2 parameters without project text.

## Metadata source and recovery

Use the [Google Fonts directory](https://fonts.google.com/metadata/fonts) for the public inventory. The [Developer API](https://developers.google.com/fonts/docs/developer_api) can provide authoritative metadata when an authorized build-time key is available. This checkout has no configured Google Fonts API key. Keep keys outside client bundles and the repository.

The [official Google Fonts repository](https://github.com/google/fonts) includes family-level metadata for subsets, categories, source variants, and variable-axis ranges. For example, the [Roboto Flex record](https://github.com/google/fonts/blob/main/ofl/robotoflex/METADATA.pb) provides axis bounds and some family-specific defaults. A Git tree lookup plus batched text-blob retrieval can inspect this metadata without downloading the font binaries. Repository inventory is a candidate source for enrichment. Service availability still needs verification against the directory or CSS2. This checkout could not resolve Google's directory, CSS2 or asset hosts, or GitHub's web, API or raw-content hosts.

Run the public refresh online or pass the raw directory JSON saved from Google. The second path is optional and useful for verification in a separate directory.

```powershell
node scripts/refresh-font-catalog.mjs
node scripts/refresh-font-catalog.mjs C:/path/google-fonts-directory.json
node scripts/refresh-font-catalog.mjs C:/path/google-fonts-directory.json C:/scratch/font-catalog.v1.json
```

The generator handles a BOM and Google's anti-XSSI prefix. It checks family count, missing records and duplicate names before atomically replacing the destination. Its output reports the source SHA-256 revision, retrieval date for live downloads or import date for local input, family and variable-family counts, raw and gzip sizes, and output SHA-256. The versioned artifact uses the canonical family name as the identity. It carries category and subsets when supplied, normalized script filters, style/weight pairs, and verified axis tags and ranges. A missing default remains absent. A slider initially requires a verified default or a saved value. Named instances remain unavailable until the source provides mappings that CAC can verify and represent.

Vite ships `public/font-catalog.v1.json` as a separate static asset when present. Browser search tries it first, then the live directory, then the Fontsource metadata mirror. With none accessible, users retain the 13 curated families. The mirror is an availability fallback. A full production snapshot must come from the authoritative directory. Saved projects retain selected family metadata, and the standalone preview retains its CSP and may fall back. See the [CSS2 reference](https://developers.google.com/fonts/docs/css2) for export stylesheet parameters.

## Production acceptance

The genuine downloaded directory was recovered from Downloads. That response uses `familyMetadataList` and `axisRegistry`. The generator supports the new envelope and the older `familyMetadata` form. The resulting snapshot contains 1,961 families, 567 with advertised variation axes. It is 600,727 B raw and 31,189 B gzip. Its source revision is `6dcff057f1511b6f9d4fa65740b120741a2b130eae6629217c8348883f03b7be`.

Normal Chrome user testing confirmed search beyond the curated collection and visible distinct specimens. The user session did not capture the successful provider. The configured order is static snapshot, Google directory, then Fontsource. Independently identify the source through browser Network requests and verify responsive reload and offline behavior once the official snapshot exists.

7R.3A-R preserves verified optional axis names, defaults, precision and complete named coordinates. The bundled Google Sans Flex Latin asset was inspected using its OpenType `fvar` and `name` tables. This asset exposes optical size and weight. It does not establish the capabilities of other Google Sans Flex deliveries. A family metadata record advertises axes, while a loaded face confirms that the browser resolved the font. Verify the delivered font binaries before claiming that non-bundled custom axes render. CSS2 requests use family/style ranges stable across value edits. The browser caches successes, backs off on errors and tries the named style/weight if the full variable request fails. The generated standalone export retains its existing CSP and engine behavior.

The production snapshot is present. Run `node scripts/check-font-catalog-live.mjs` from a network-enabled environment to verify Google-hosted font responses. Local binary verification leaves live service behavior open.
