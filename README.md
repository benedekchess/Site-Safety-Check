# Site Safety Check

A cross-browser Manifest V3 extension that warns you about suspicious websites before you interact with them. Uses local-only heuristics (no analytics, no telemetry, no Google scraping) with an optional domain-age lookup via RDAP.

## What it does

When you visit a new website (fewer than 5 visits to that domain), the extension scores the page using local signals:

- HTTPS usage
- Known-danger blocklist
- Lookalike/typosquat domain names (e.g. a domain resembling a well-known brand)
- Random, hyphenated, or numeric domain names
- Countdown / expiry timers and pressure language
- Buttons that redirect to a different domain
- Blocking overlays and traps
- Missing privacy policy, terms, or contact information
- Very large advertised discounts
- Very recently registered domains (only when you enable domain age)
- Same-site product review complaints (1★/2★)

If a page scores as suspicious, a warning is shown so you can decide whether to continue. Sites you visit often (5+ visits) and sites you skip are never re-scanned, so known-safe pages don't flash a warning.

## What it does NOT do

- No analytics or telemetry of any kind.
- No network calls except the optional RDAP domain-age lookup (when you turn it on) and same-site review pages you choose to read.
- No Google scraping or API use.
- No shopping/comparison features.

## Install (developer mode, no store submission yet)

Pre-built packages are in `extension files/`:

- `extension files/scamshield-chromium.zip` — Chrome / Edge / Brave
- `extension files/scamshield-firefox.zip` — Firefox

### Chrome / Edge / Brave (Chromium)
1. Download `extension files/scamshield-chromium.zip` and unzip it to a folder (e.g. `scamshield-chromium/`).
2. Open `chrome://extensions` (or `edge://extensions` / `brave://extensions`).
3. Enable **Developer mode**.
4. Click **Load unpacked** and select the folder that contains `manifest.json` (the folder you unzipped the zip into).
5. The Site Safety Check icon appears in the toolbar.

### Firefox
1. Get `extension files/scamshield-firefox.zip`.
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on...** and select `extension files/scamshield-firefox.zip` directly (Firefox loads the zip without extracting).
4. The temporary add-on lasts until you restart Firefox. For a persistent install, sign and submit via addons.mozilla.org (see Publishing below).

**If Brave/Chrome says "Manifest file is missing or unreadable":** the folder you selected must directly contain `manifest.json`. Select the folder you get after unzipping the package (e.g. `scamshield-chromium/`), not the folder containing the zip, not the repo root, and not a folder that only contains `manifest.chromium.json`. After `npm run build`, select `dist/chromium`. Check with `test -f <folder>/manifest.json`.

To rebuild the packages from source: `npm run build`, which writes the same zips to `extension files/` and verifies each package (manifest at the zip root, required files, and target-specific manifest fields) before finishing.

## How to use

- **Toolbar popup:** Click the extension icon to see the latest scan result for the current site (rating, label, reasons, trust level, review summary), or "No scan result for this site yet." if nothing has been scanned.
- **Domain age:** The popup has a "Check domain age" toggle, off by default. Turning it on sends the domain name to the registry RDAP server (rdap.org) to check when it was registered; recently registered domains add to the suspicion score. The extension asks for permission the first time you enable it.
- **Reset visit counts:** Clears the per-domain visit counter so sites are re-evaluated.
- **Skipped domains:** Sites you skip ("Don't show again for this site") are listed in the popup with a Remove button each.

## Privacy

All data is stored locally in your browser (`storage.local`) and never leaves your device except:

- Optional RDAP lookup: when domain age is enabled AND you grant permission, the domain name is sent to `https://rdap.org/domain/<domain>`. Results are cached locally. Default: off.
- Same-site reviews: on product pages, the extension reads review text from the same website's own domain only. It never fetches Google or third-party review sites.

Stored items (`storage.local`):
- `visitCounts`: visit count per registrable domain.
- `skipDomains`: domains you've chosen to skip.
- `settings`: domain age on/off.
- `rdapCache`: cached RDAP results.
- `lastResult`: the latest scan result for the toolbar popup.

## Permissions explained

- `storage`: remember visit counts, skip list, settings, and cached results locally.
- `tabs`: open a new tab for the "Search Google reviews" action.
- `webNavigation` / `webNavigation` events: count top-level navigations per domain so known sites aren't re-scanned.
- `webRequest`, `webRequestBlocking` (Firefox only): inspect and, when suspicious, replace the page response with a warning before it renders.
- `optional_host_permissions: https://*/*`: declared but **not granted by default**. Only requested when you enable domain age, so the optional RDAP lookup can reach `https://rdap.org`. This permission is not used for anything else.

## Limitations

- Registrable-domain (eTLD+1) detection uses a built-in list of common multi-part suffixes; rare country-code suffixes may be mis-scoped.
- The 3-second scan cap means very slow pages may not get a warning (the shield is removed and no false-positive warning is shown).
- Review detection is heuristic and may miss site-specific review widgets; it reports the actual count it finds.
- Firefox MV3 blocking support varies by version; this targets modern Firefox (strict_min_version 109).

## Build

Requires Node.js (>=18) and the `zip` command.

```
npm install   # no runtime dependencies; only for the lockfile
npm run build
```

This produces `extension files/scamshield-chromium.zip` (Chrome/Edge/Brave) and `extension files/scamshield-firefox.zip` (Firefox), and copies them to `dist/` as build intermediates.

To load: unzip the Chromium zip and use **Load unpacked** (Developer mode) in Chrome/Edge/Brave; on Firefox use **Load Temporary Add-on** and pick the Firefox zip directly.

## Localhost test fixtures

`test-sites/` contains 20 generated static pages covering clean pages, pressure/countdown/discount language, fake cross-domain redirects, missing policies, combinations, and a product page with bad reviews. See `test-sites/README.md` for details.

```sh
node test-sites/generate.mjs          # regenerate the fixtures
cd test-sites && python3 -m http.server 8080
```

Load the extension, open `http://localhost:8080/s01-clean.html`, and reset visit counts in the popup between fixtures: all fixtures share the registrable domain `localhost`, and the extension scans only the first 5 visits per domain. Because every fixture is HTTP, the minimum possible rating is 2 (the HTTPS signal).

`node test-sites/compute-ratings.mjs` checks the fixtures against the extension's shared scoring modules and writes `expected-risk.md` / `expected-risk.json`. Current distribution: 4 rating-2, 5 rating-3, 5 rating-4, and 6 rating-5 fixtures.

## Screenshots

![Screenshot placeholder](docs/screenshot-placeholder.png)

Screenshot images still need to be captured from a real installation and added to `docs/` or `store-listings/` assets.

## Publishing (no submission done here)

- **Chrome Web Store:** load the unpacked `dist/chromium` folder, then package and publish via the Chrome Web Store developer dashboard. A one-time developer fee applies.
- **Edge Add-ons:** submit the Chromium package via the Edge Add-ons developer portal.
- **Firefox / AMO:** sign the package with `web-ext sign` (requires AMO API credentials) or submit via addons.mozilla.org for review and signing.

No store submission is performed by this repository.

## License

MIT. See `LICENSE`.
