# Changelog

## 0.1.0 — Initial release

- Cross-browser Manifest V3 extension (Chrome/Edge/Brave + Firefox).
- Local-only suspicion scoring with blocklist, lookalike, HTTPS, countdown, pressure, policy, discount, and product-page signals.
- Optional RDAP domain-age lookup (off by default, permission-gated).
- Chromium: document_start content script with shield and 3-second cap; in-page warning modal.
- Firefox: blocking webRequest + filterResponseData warning page replacement.
- Toolbar popup: last result, domain-age toggle, visit-count reset, skip-list manager.
- Same-site product review check with trust level.
- Unit tests (Node built-in test runner), build script, docs, and store listing drafts.
