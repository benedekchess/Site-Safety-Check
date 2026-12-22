# Firefox Add-ons (AMO) listing — Site Safety Check

## Title
Site Safety Check

## Short description
Warns you about suspicious websites before you interact with them.

## Long description
Site Safety Check scores websites using local-only heuristics and shows a warning when a page looks suspicious. No analytics, no telemetry, no Google scraping. Optional domain-age lookup via RDAP (off by default).

## Category
Security & privacy

## Permissions justification
- storage: keep visit counts, skip list, settings, and cached results locally.
- tabs: open a new tab for "Search Google reviews".
- webNavigation: count top-level navigations per domain.
- webRequest, webRequestBlocking: inspect and, when suspicious, replace the page response with a warning before it renders (Firefox MV3 blocking).
- optional_host_permissions https://*/*: declared but not granted by default; only used when you enable domain age, to query rdap.org.

## Privacy summary
All data is stored locally in your browser. The only optional network call is the RDAP domain-age lookup (rdap.org) when you enable it. Same-site review pages are read from the website's own domain only.

## Add-on ID
site-safety-check@scamshield.local

## Testing notes
Load `dist/scamshield-firefox.zip` as a temporary add-on in `about:debugging`. Verify the blocking warning page replaces suspicious responses and the warning page actions (continue / skip / search reviews) work.

## Signing
Sign with `web-ext sign` using AMO API credentials, or submit via addons.mozilla.org for review and signing. `web-ext` is not installed in this repository; run signing locally.

## Assets needed
- Icons: 16/32/48/128 PNG (in `icons/`).
- Screenshots of the warning page and popup (placeholder in README only; capture real screenshots before submitting).
