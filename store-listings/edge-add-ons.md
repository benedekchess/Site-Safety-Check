# Edge Add-ons listing — Site Safety Check

## Title
Site Safety Check

## Short description
Warns you about suspicious websites before you interact with them.

## Long description
Site Safety Check scores websites using local-only heuristics and shows a warning when a page looks suspicious. No analytics, no telemetry, no Google scraping. Optional domain-age lookup via RDAP (off by default). Works on Chrome, Edge, and Brave.

## Category
Security & privacy

## Permissions justification
- storage: keep visit counts, skip list, settings, and cached results locally.
- tabs: open a new tab for "Search Google reviews".
- webNavigation: count top-level navigations per domain so known sites aren't re-scanned.
- optional_host_permissions https://*/*: declared but not granted by default; only used when you enable domain age, to query rdap.org.

## Privacy summary
All data is stored locally in your browser. The only optional network call is the RDAP domain-age lookup (rdap.org) when you enable it. Same-site review pages are read from the website's own domain only.

## Testing notes
Load the unpacked `dist/chromium` folder in Edge developer mode. Verify no shield on known-safe/repeat pages, a warning on newly visited suspicious pages, and skip/reset behavior in the popup.

## Assets needed
- Icons: 16/32/48/128 PNG (in `icons/`).
- Screenshots of the warning modal and popup (placeholder in README only; capture real screenshots before submitting).
