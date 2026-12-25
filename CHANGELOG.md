# Changelog

## 0.4.10 — Messages and safe-popup skip

- Shorter 4/5 and 5/5 messages.
- The 1/5 popup also has "Don't show again for this site".

## 0.4.9 — Faster scans

- Slow images and ads no longer hold up the scan.
- Smaller AI request, and low reasoning effort on the default Groq model.

## 0.4.8 — One popup design

- Every popup is a centered, rounded card with an icon for the safety level.
- Popups no longer load Google Fonts, so no request goes to Google.

## 0.4.7 — One scan per site

- A site is scanned once per browser session; moving between its pages shows no new scan or popup.
- Fixed: a background that had just woken up could answer "AI scanning not configured".

## 0.4.6 — Message as the popup heading

- The rating message is now the bold heading of the popups and warning page, with "Rating n/5" below.

## 0.4.5 — Consistent scan results

- The page is read after it has loaded, not while it is still empty.
- AI temperature is 0, and the same page keeps its verdict for an hour ("Reset visit counts" clears it).

## 0.4.4 — Three background colors

- Popup backgrounds: green for 1–2/5, orange for 3/5, red for 4–5/5.

## 0.4.3 — Rating messages and full-color popups

- New messages for all five ratings.
- The whole popup takes its rating color; 3/5 is orange.

## 0.4.2 — Firefox scanning fix

- The Firefox manifest was missing the content script, so pages were never scanned and no popups appeared.

## 0.4.1 — No scans on searches

- Search engine home and results pages are no longer scanned; sites opened from them still are.

## 0.4.0 — Themes and popup size

- Setup window: Light, Dark, four Catppuccin themes and a custom theme with a color wheel.
- Popup size slider (80–150%) for the toolbar popup, in-page popups and warning page.

## 0.3.9 — Popup and warning redesign

- Redesigned the safe-site popup (centered card, shield icon, "Got it!" button).
- Toolbar popup and warning page use a red background for ratings 3+ and green below.

## 0.3.6 — Colored popups + position setting

- Popups are now color-coded: green for safe sites (rating 1), orange for suspicious, red for dangerous (rating 4+).
- Added **Warning position** setting in the popup: Top left / Top center / Top right, persisted to storage and applied to every in-page modal.
- Added i18n strings for position labels.

## 0.3.5 — Confirmation popup on safe sites too

- Added `showSafeModal`: the extension now shows a confirmation popup even when a scanned site is safe (rating 1), so users know the extension tested the page (rating + "Safe" + AI summary).
- Safe modal has an OK button and dismisses on click or Escape.
- Suspicious/dangerous (rating 2+) still shows the existing warning modal with skip option.

## 0.3.4 — Remove OpenAI provider (no free tier)

- Removed the OpenAI provider from the config, popup, and setup window (OpenAI no longer has a free tier). Groq and Google remain.
- Removed `api.openai.com` from `host_permissions` (no longer called).

## 0.3.3 — Fix Groq model (deprecated ID) + automatic fallback

- Fixed the Groq default model: `llama-3.3-70b-versatile` was deprecated by Groq (shutdown 2026-08-16) and returned 404. Default is now `openai/gpt-oss-20b` (currently valid, free tier). Setup window default updated too.
- Added automatic fallback: if a saved model returns a 404 "model does not exist" error, the extension retries once with the provider default and persists the corrected model — so an already-saved deprecated model self-heals without user action. Non-model errors (401/403/network) are not retried.

## 0.3.2 — Fix AI API access (host permissions) and error detail

- Fixed a systemic blocker: the extension had no host permissions for the AI API hosts and never requested them, so the background service worker could not reach Groq/Google/OpenAI at all — every key failed at the network level regardless of validity. Added required `host_permissions` for the three API hosts (removed the broad optional `https://*/*`).
- Improved error surfacing: API failures now include the provider's HTTP status and error message (e.g. "AI API error: 401 — Invalid API key"), and network failures (missing permission/CORS) are reported distinctly.

## 0.3.1 — Fix API key recognition

- Fixed popup "Test key"/"Save API key" not working on a saved key: the key field was readonly and showed a mask, so the buttons rejected it. The field is now editable (prefilled with the mask), "Test key" validates the stored key when the field is untouched, and "Save API key" can replace it.
- Fixed the popup having no key field when no key was configured (it only offered "Open setup window"); it now always shows the key field.
- Fixed the Google/Gemini provider: it now sends the key in the `x-goog-api-key` header (was `Authorization: Bearer`, which the Gemini API rejects) and builds the endpoint per model.
- Fixed the Google provider dropping the system prompt; the safety/JSON instruction is now passed via `systemInstruction`.
- Fixed the popup "Check domain age" toggle not persisting (background was missing the `SET_DOMAIN_AGE_ENABLED` handler).

## 0.3.0 — First-run setup window

- Added `setup/setup.html` and `setup/setup.js`: a dedicated setup window that opens automatically when the extension is first installed (`runtime.onInstalled` reason `install`)
- Setup window lists popular AI providers with free API keys (Groq, Google Gemini, OpenAI) with links to create keys
- Setup window lets user select provider, paste API key, save/test/remove key, and enable/disable scanning
- Popup shows an "Open setup window" button when no API key is configured
- `background.js` registers `runtime.onInstalled` and handles `OPEN_SETUP` message
- Build verification includes setup files (`setup/setup.html`, `setup/setup.js`)
- Version bumped to 0.3.0

## 0.2.0 — AI-powered safety scanning

- Replaced local-heuristic scoring with AI-powered safety scanning via user-configured API key
- Supported providers: Groq (llama-3.3-70b-versatile), Google (gemini-1.5-flash), OpenAI (gpt-4o-mini)
- Popup: API key setup, provider dropdown, model field, enable/disable toggle, Save/Test/Remove buttons
- Content script: shows "Scanning with AI…" shield, sends page data to background for AI analysis
- Warning modal: shows AI verdict, confidence, reasons, summary
- Removed: local blocklist, lookalike detection, pressure-language detection, countdown/discount detection, missing-policies detection, product-page review checking, RDAP domain-age lookup, Firefox webRequestBlocking path
- Storage: added apiKey, apiProvider, aiModel, aiScanEnabled
- Removed Firefox webRequest and webRequestBlocking permissions

## 0.1.0 — Initial release

- Cross-browser Manifest V3 extension (Chrome/Edge/Brave + Firefox).
- Local-only suspicion scoring with blocklist, lookalike, HTTPS, countdown, pressure, policy, discount, and product-page signals.
- Optional RDAP domain-age lookup (off by default, permission-gated).
- Chromium: document_start content script with shield and 3-second cap; in-page warning modal.
- Firefox: blocking webRequest + filterResponseData warning page replacement.
- Toolbar popup: last result, domain-age toggle, visit-count reset, skip-list manager.
- Same-site product review check with trust level.
- Unit tests (Node built-in test runner), build script, docs, and store listing drafts.
