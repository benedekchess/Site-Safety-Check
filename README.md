# ScamShield — Site Safety Check

A cross-browser Manifest V3 extension that scans websites for safety using an AI provider (Groq or Google Gemini). Enter an API key to enable scanning. Version 0.4.1.

Repo: https://github.com/benedekchess/Site-Safety-Check.git

## What it does

- AI-powered safety scan: on a scannable navigation, the extension sends page data (URL, domain, HTTPS, title, visible text, and a link sample) to your configured AI provider.
- The AI returns a verdict (`safe` / `suspicious` / `dangerous`) with confidence and reasons, mapped to a 1–5 rating.
- On first use, enter an API key in the popup, choose a provider/model, and enable AI scanning (Save / Test / Remove buttons).
- Suspicious or dangerous pages show a warning modal (AI is async, so the warning appears after the page loads; the page is never blocked mid-stream).
- Search engine home and results pages (Google, Bing, DuckDuckGo, Brave and others) are not scanned.
- Sites visited 5+ times and domains you skip are not re-scanned.
- Popup shows the latest scan result for the current site.

## Appearance

The setup window has themes (Light, Dark, Catppuccin Latte, Frappé, Macchiato, Mocha, Custom with a color wheel) and a popup size slider (80–150%).

## What it does NOT do

- No local heuristics: no blocklist, no lookalike/typosquat detection, no pressure-language detection, no product review checking.
- No RDAP domain-age lookup by default (retained but disabled by default; not part of AI scanning).
- No Google scraping unless your AI provider does so itself.
- No analytics or telemetry.

## Install (developer mode, no store submission)

Prebuilt packages are in `extension files/`:

- `extension files/scamshield-chromium.zip` — Chrome / Edge / Brave
- `extension files/scamshield-firefox.zip` — Firefox

### Chrome / Edge / Brave (Chromium)
1. Unzip `scamshield-chromium.zip` to a folder (e.g. `scamshield-chromium/`).
2. Open `chrome://extensions` (or `edge://extensions` / `brave://extensions`).
3. Enable **Developer mode**.
4. Click **Load unpacked** and select the folder that directly contains `manifest.json` — e.g. `dist/chromium` after `npm run build`, or the folder you unzipped the zip into.
5. The Site Safety Check icon appears in the toolbar.

**Brave/Chrome "Manifest file is missing or unreadable":** select the folder that directly contains `manifest.json`. Not the folder containing the zip, not the repo root, and not a folder that only contains `manifest.chromium.json`. Verify with `test -f <folder>/manifest.json`. After `npm run build`, select `dist/chromium`.

### Firefox
1. Get `extension files/scamshield-firefox.zip`.
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on...** and select the Firefox zip directly (Firefox loads the zip without extracting).
4. The temporary add-on lasts until you restart Firefox.

## How to use

1. **API key setup (first run):** When the extension is first installed, a setup window opens automatically. It lists popular providers with free API keys (Groq, Google Gemini) with links to create keys. Select a provider, paste your API key, and click **Save & enable**. You can reopen the setup window anytime via the popup's **Open setup window** button or from the toolbar.
2. **Scanning flow:** Visit a site. On the first 5 visits to a domain (unless skipped) with AI scanning enabled, the extension gathers page data and calls your AI provider; the result (verdict, confidence, reasons) is stored locally.
3. **Warning modal:** Suspicious or dangerous results inject a warning modal showing the verdict, confidence, and reasons.
4. **Skip / reset:** Skip a domain to stop re-scanning it (listed in the popup with a Remove button each). Click **Reset visit counts** to clear per-domain visit counters so sites are re-evaluated.

## Privacy

- API key and scan results are stored locally in your browser (`storage.local`); nothing is sent to the ScamShield authors.
- Page content (URL, domain, title, visible text, links) is sent to your AI provider for analysis; the provider's privacy policy and terms apply.
- Network calls go only to the AI provider endpoint (and optionally `rdap.org` if you enable domain age).

## Permissions explained

- `storage`: persist visit counts, skip list, settings, API key/provider/model, and last scan result locally.
- `tabs`: extension messaging support.
- `webNavigation`: count top-level navigations per domain so known sites (5+ visits) aren't re-scanned.
- `host_permissions`: `https://api.groq.com/*`, `https://generativelanguage.googleapis.com/*` — required so the background service worker can reach the AI provider endpoints for scanning. Nothing else is accessed.

## Limitations

- Verdicts depend on your AI provider's accuracy and model; false positives and false negatives are possible.
- An API key is required; scanning is disabled until one is configured and enabled.
- Each scannable navigation makes a network call to the AI provider (latency, provider outages, and the provider's rate limits apply).
- 30-second request timeout per AI call.
- Because AI is async, the warning appears after the page loads; the extension cannot block page render (no `webRequestBlocking` path).
- Only the first 5 visits per domain are scanned; skipped domains are never re-scanned.

## Build

Requires Node.js >=18 and the `zip` command.

```
npm install   # lockfile only; no runtime dependencies
npm run build
```

`npm run build` produces `extension files/scamshield-chromium.zip` and `extension files/scamshield-firefox.zip` (also copied to `dist/` as build intermediates) and verifies each package (manifest at the zip root, required files, target-specific manifest fields).

## Localhost test fixtures

`test-sites/` contains generated static pages.

```
node test-sites/generate.mjs   # regenerate fixtures
cd test-sites && python3 -m http.server 8080
```

Load the extension, open `http://localhost:8080/...` fixtures, and reset visit counts in the popup between pages: all fixtures share the `localhost` domain, and the extension scans only the first 5 visits per domain.

## Screenshots

![Screenshot placeholder](docs/screenshot-placeholder.png)

Screenshot images still need to be captured from a real installation and added to `docs/` or `store-listings/` assets.

## Publishing (no submission done here)

No store submission is performed by this repository. Publish manually: Chrome Web Store, Edge Add-ons, or Firefox AMO (sign with `web-ext sign` or submit for review).

## License

MIT. See `LICENSE`.
