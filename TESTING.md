# Testing Site Safety Check

This file explains how to build, load, and manually test the Site Safety Check extension. Unit tests are run with `npm test`.

## Prerequisites

- Node.js >= 18
- The `zip` command (for `npm run build`)
- Chrome, Edge, Brave, or Firefox

## 1. Build the extension

```bash
npm run build
```

This produces:

- `dist/scamshield-chromium.zip` — unzip to `dist/chromium` for Chrome/Edge/Brave
- `dist/scamshield-firefox.zip` — load directly in Firefox

You can also build a single target:

```bash
npm run build:chromium
npm run build:firefox
```

## 2. Run unit tests

```bash
npm test
```

Expected output: all suites pass (currently 40 tests, 0 failures). Run before making changes to confirm nothing is broken.

## 3. Load in Chrome / Edge / Brave (Chromium)

1. Unzip `dist/scamshield-chromium.zip` into a folder (e.g. `dist/chromium`).
2. Open `chrome://extensions` (or `edge://extensions` / `brave://extensions`).
3. Enable **Developer mode** (toggle in the top right).
4. Click **Load unpacked** and select the `dist/chromium` folder.
5. The Site Safety Check icon appears in the toolbar.

## 4. Load in Firefox

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on...**
3. Select `dist/scamshield-firefox.zip` (or unzip `dist/firefox` and load that folder).
4. The add-on lasts until Firefox is restarted.

## Troubleshooting

### "Manifest file is missing or unreadable"

The browser requires the selected folder to contain `manifest.json` directly. This happens when a parent folder is selected, when a folder contains only `manifest.chromium.json`, or when the zip was not extracted.

- Correct Chromium folder: the extracted package folder (e.g. `scamshield-chromium/`) or `dist/chromium` after `npm run build`.
- Incorrect: the repo root, the parent of the extracted folder, the folder containing the `.zip`, or a folder with only `manifest.chromium.json`.

Preflight check:

```sh
test -f /path/to/extension/manifest.json && echo "manifest ok"
```

`npm run build` verifies each package before finishing: it checks the extracted folder and zip for `manifest.json` and required files, and checks the Chromium `service_worker` or Firefox `background.scripts` + Gecko ID. A missing or malformed package fails the build. `dist/` is gitignored, so a fresh clone must run `npm run build` before loading `dist/chromium`.

## 5. Manual test scenarios

| # | Scenario | Steps | Expected result |
|---|----------|-------|-----------------|
| 1 | Known-safe page | Visit any HTTPS page twice (or more). | No shield or warning appears after the page is trusted (5+ visits). |
| 2 | New unknown HTTPS page | Visit a fresh HTTPS page you've never loaded. | A "Checking site safety…" shield appears briefly, then either disappears (safe) or a warning modal shows (suspicious). |
| 3 | Blocklisted domain | Visit a domain from `data/blocklist.json` (e.g. `scam-example.invalid`). | Rating 5 warning: "Very suspicious, known dangerous". |
| 4 | Lookalike domain | Visit a domain resembling a known brand (e.g. `paypai.com`, `paypal-secure.com`). | Warning modal shows a lookalike reason. |
| 5 | HTTP (no HTTPS) | Visit an HTTP page. | Warning includes "The site is not using a secure HTTPS connection." |
| 6 | Skip domain | On a warning modal, click "Don't show again for this site". | Warning disappears; the domain is added to Skipped domains in the popup and is not re-scanned. |
| 7 | Remove skip | In the popup, click Remove next to a skipped domain. | The domain is removed from the skip list and may be scanned again. |
| 8 | Reset visit counts | Open the popup and click "Reset visit counts". | Status message confirms reset; previously trusted sites are re-evaluated on next visit. |
| 9 | Domain age toggle | Open the popup, toggle "Check domain age". | A permission prompt appears the first time. When allowed, recently registered domains (<90 days) add a young-domain reason. |
| 10 | Popup result view | Open the popup after a scan. | Shows the latest rating, label, reasons, trust level, and review summary; or "No scan result for this site yet." |
| 11 | Search Google reviews | On a warning modal with a review warning, click "Search Google reviews". | A new tab opens with a Google search for the domain + "reviews". |
| 12 | Product page review check | Visit a page with add-to-cart/checkout and same-site review links. | Popup/modal shows "Checked X one-star and Y two-star reviews" plus a trust level; a high complaint rate triggers a review warning. |

## 6. What to verify

- **No flash on known sites:** Pages visited 5+ times never show the shield.
- **3-second cap:** On very slow pages the shield is removed and no false-positive warning is shown.
- **No inline scripts:** All JS lives in `.js` files; HTML loads scripts only by `src`.
- **Permissions:** The extension requests only `storage`, `tabs`, `webNavigation` (Chromium) plus `webRequest`/`webRequestBlocking` (Firefox). `optional_host_permissions: https://*/*` is declared but not granted by default — only used when you enable domain age.
- **Network:** Except for the optional RDAP lookup (`rdap.org`) and same-site review pages, the extension makes no network calls.

## 7. Reset state between tests

Visit counts and skip lists are stored in `chrome.storage.local`. To clear them:

- Popup → "Reset visit counts" clears visit counts.
- Popup → Skipped domains → Remove clears individual skips.
- Or reload the extension in `chrome://extensions` / `about:debugging` to reset in-memory background state (persisted storage remains).
