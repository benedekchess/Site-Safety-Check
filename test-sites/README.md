# Localhost test fixtures

20 static pages used to validate Site Safety Check's risk logic. They cover clean pages, pressure/countdown/discount language, fake cross-domain redirects, missing policies, combinations, and a product page with bad reviews.

Each page is self-contained and uses only relative links plus one `https://example.com` link for the fake-redirect case.

## Regenerate

```sh
node test-sites/generate.mjs
```

This overwrites `s01-clean.html` through `s20-pressure-discount-missing.html`. Edit `generate.mjs` first if you change a fixture.

## Serve

From this directory:

```sh
python3 -m http.server 8080
```

Then open `http://localhost:8080/s01-clean.html`, etc. Any static server works.

## Test in the browser

1. Load the extension (unpacked Chromium zip or temporary Firefox add-on).
2. Open a fixture page.
3. Read the shield/warning: rating 1 shows nothing; ratings 2–5 show the warning modal.
4. Between fixtures, open the popup and click **Reset visit counts**.

Important: every fixture shares the registrable domain `localhost`, and the extension scans only the first 5 visits per domain (MAX_VISITS_BEFORE_TRUST). Visiting all 20 in one browser session without resetting will make later pages skip scanning. A visit is counted when a top-level page finishes loading, so navigating from one fixture to another counts as a visit.

All fixtures are `http://`, so every result includes the missing-HTTPS signal (+2). The minimum observable rating is 2; a clean page cannot be rated 1 on `http://localhost`.

## Expected results

Run the checker against the same shared modules used by the extension:

```sh
node test-sites/compute-ratings.mjs
```

It writes `expected-risk.json` and `expected-risk.md`, asserts each fixture's rating and signal set, and exits non-zero on drift. Summary: four rating-2 fixtures (`s01`, `s02`, `s06`, `s17`), five rating-3, five rating-4, and six rating-5. `s15` is rating 3 with Low trust because both embedded 1-star reviews report non-delivery/mismatch (100% complaint rate, `reviewWarning`).

The checker does not fetch review pages: fixtures carry their review JSON-LD on the product page, matching the content script's local-snippet path. The extension's same-site review-fetch path is covered by unit tests and the browser manual flow.

## Limitations of these fixtures

- Static HTML only: no real countdown timers, blocking overlays, beforeunload traps, or dynamic DOM. Timer/overlays are represented by text and class markers that the shared detectors recognize.
- No blocklist hits and no RDAP results (`localhost` is not on the local blocklist; domain-age lookup would not produce a young-domain hit). Rating 5 comes from accumulated signals.
- The product fixture has one product and two reviews, not the 20+20 cap; it exercises the complaint-rate logic, not pagination or capping.
- Firefox's blocking path replaces the response with the warning page; the expected ratings are the same because both paths share `analyzePage`.