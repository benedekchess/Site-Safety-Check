# Changelog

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
