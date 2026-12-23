# Testing Site Safety Check (v0.3.0)

Site Safety Check is a cross-browser Manifest V3 extension that warns about suspicious websites using AI-powered safety scanning. The user supplies an API key from Groq, Google, or OpenAI via a dedicated setup window that opens on first install. Local heuristics (blocklist, lookalike, pressure language, countdown, discount, missing policies, product reviews, RDAP) and Firefox webRequestBlocking have been removed.

Repo: https://github.com/benedekchess/Site-Safety-Check.git

## Prerequisites

- Node.js >= 18
- The `zip` command (for `npm run build`)
- Chrome, Edge, Brave, or Firefox
- An AI API key from one of: Groq, Google (Gemini), or OpenAI

## 1. Build the extension

```bash
npm run build
```

Outputs:

- `dist/scamshield-chromium.zip` — unzip to `dist/chromium` for Chrome/Edge/Brave (load unpacked)
- `dist/scamshield-firefox.zip` — load directly in Firefox (Load Temporary Add-on)

Single targets: `npm run build:chromium`, `npm run build:firefox`.

`dist/` is gitignored; a fresh clone must run `npm run build` before loading.

## 2. First-run setup window

On first install (`runtime.onInstalled` reason `install`), the extension opens a setup window (`setup/setup.html`) automatically. The window:

- Lists popular providers with free API keys: Groq (groq.com/console), Google Gemini (aistudio.google.com/apikey), OpenAI (platform.openai.com/api-keys)
- Lets you select a provider (highlighted), paste an API key, and choose a model
- Buttons: **Save & enable** (saves key/provider/model and enables scanning), **Test key** (validates without saving), **Remove key** (clears everything), **Enable AI scanning** checkbox
- Links section: direct URLs to create free API keys for each provider

You can reopen the setup window anytime via the popup's **Open setup window** button (shown when no API key is configured).

## 4. Configure the API key (popup method)

1. Load the extension (see sections 5 or 6).
2. Click the extension icon to open the popup.
3. Enter your API key in the **API key** field.
4. Select a provider from the **Provider** dropdown (Groq, Google, OpenAI).
5. Optionally enter a model (default is used if blank).
6. Check **Enable AI scanning**.
7. Click **Save**.
8. Click **Test key** to validate the key works with the selected provider ("API key works." confirms success).

Scanning only runs when an API key is saved, a provider is selected, and AI scanning is enabled.

## 4. Run unit tests

```bash
npm test
```

Runs the Node built-in test suite over the shared modules (`domain`, `storage`, `messages`, `i18n-text`, `ai`). All suites must pass before and after changes.

## 5. Load in Chrome / Edge / Brave (Chromium)

1. Unzip `dist/scamshield-chromium.zip` into a folder (e.g. `dist/chromium`).
2. Open `chrome://extensions` (or `edge://extensions` / `brave://extensions`).
3. Enable **Developer mode**.
4. Click **Load unpacked** and select the folder that directly contains `manifest.json` (e.g. `dist/chromium`).
5. The Site Safety Check icon appears in the toolbar.
6. On first install, the setup window opens automatically. You can reopen it via the popup's **Open setup window** button.

## 6. Load in Firefox

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on...**
3. Select `dist/scamshield-firefox.zip` directly (Firefox loads the zip without extracting).
4. On first install, the setup window opens automatically.
5. The temporary add-on lasts until Firefox is restarted.

## Troubleshooting

### "Manifest file is missing or unreadable"

The selected folder must directly contain `manifest.json`. Select the extracted package folder (e.g. `dist/chromium`), not the repo root, not the folder containing the `.zip`, and not a folder that only contains `manifest.chromium.json`.

Preflight check:

```sh
test -f /path/to/extension/manifest.json && echo "manifest ok"
```

### "AI scan failed"

- Confirm an API key is saved in the popup.
- Confirm the provider dropdown matches the key's provider (Groq / Google / OpenAI).
- Click **Test key** to validate; a network error means the key is invalid, revoked, or the provider endpoint is unreachable.

### "No scan result"

- Confirm **Enable AI scanning** is checked in the popup.
- Confirm an API key is configured.
- The site must be HTTP/HTTPS and visited fewer than 5 times (known-safe sites are not re-scanned).
- Open the popup after a scan to see the latest result, or "No scan result for this site yet." if nothing has been scanned.

## Manual test scenarios

| # | Scenario | Steps | Expected result |
|---|----------|-------|-----------------|
| 1 | First-run setup window opens | Load the extension fresh (new profile or uninstall/reinstall). | On install, the setup window (`setup/setup.html`) opens automatically, listing Groq/Google/OpenAI with links to create free keys. |
| 2 | Save key via setup window | In the setup window, select a provider, paste a key, click **Save & enable**. | Key/provider/model saved; enable toggle on; popup shows configured key with masked value, provider, model, and enable toggle. |
| 3 | Test key via setup window | In the setup window, paste a key, click **Test key** (without saving if desired). | "API key works." on success; "Test failed: …" on invalid key or bad provider. |
| 4 | Open setup window from popup | With no key saved, open the popup and click **Open setup window**. | Setup window opens in a new tab. With a key saved, popup shows masked key + **Set**/**Test**/**Remove** controls. |
| 5 | No API key configured | Open the popup with no API key saved; visit a new page. | Popup shows "No API key configured." and an "Open setup window" button; scanning is disabled; new pages show "AI safety scanning not configured". |
| 6 | API key configured + safe page | Save a valid API key, enable scanning, visit a safe HTTPS page (<5 visits). | AI returns `safe`; shield appears briefly then clears; no warning modal. |
| 7 | API key configured + suspicious page | Visit a suspicious page (<5 visits). | AI returns `suspicious` or `dangerous`; warning modal shows rating, label, reasons, and summary. |
| 8 | Test API key button | In the popup, enter a key, select a provider, click **Test key**. | "API key works." appears on success; "Test failed: …" appears on invalid key or bad provider. |
| 9 | Skip domain | On a warning modal, click "Don't show again for this site". | Warning disappears; the domain is added to Skipped domains in the popup and is not re-scanned. |
| 10 | Remove skip | In the popup, click **Remove** next to a skipped domain. | The domain is removed from the skip list and may be scanned again on next visit. |
| 11 | Reset visit counts | Open the popup and click **Reset visit counts**. | Status message confirms "Visit counts reset."; previously trusted sites are re-evaluated on next visit. |
| 12 | Domain age toggle | Open the popup, toggle **Check domain age**. | A permission prompt appears the first time; when allowed, the domain name is sent to the RDAP server for age lookup. |

## What to verify

- **No flash on known sites:** Pages visited 5+ times never show the shield or warning.
- **AI scanning only when enabled:** No AI API call is made unless an API key is saved, a provider is selected, and **Enable AI scanning** is checked.
- **Network calls to AI provider only:** Network traffic goes only to the configured AI provider endpoint (Groq/Google/OpenAI); RDAP is optional and permission-gated, with no other external calls.
- **No inline scripts:** All JavaScript lives in `.js` files; HTML loads scripts only by `src`.
- **Permissions:** The extension requests `storage`, `tabs`, and `webNavigation`, and `host_permissions` for the three AI API hosts (api.groq.com, generativelanguage.googleapis.com, api.openai.com) so the background can reach the provider. No other hosts are accessed. Firefox no longer uses `webRequest` or `webRequestBlocking`.

## Reset state between tests

Visit counts and skip lists are stored in `chrome.storage.local`. To clear them:

- Popup → **Reset visit counts** clears visit counts.
- Popup → Skipped domains → **Remove** clears individual skips.
- Or reload the extension in `chrome://extensions` / `about:debugging` to reset in-memory background state (persisted storage remains).
