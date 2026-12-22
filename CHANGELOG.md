# Changelog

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
