# AI scan test fixtures

20 static pages used to validate AI-based safety scanning behavior. Each page contains text signals a provider should weigh (pressure language, countdowns, discounts, fake cross-domain redirects, missing policies, bad product reviews) plus a clean baseline set.

Each page is self-contained HTML, served from `localhost` (one registrable domain). Visit counts still apply: the extension scans only the first 5 visits per domain, so reset visit counts between fixtures when testing in a browser.

## Regenerate

```sh
node test-sites/generate.mjs
```

Overwrites `s01-clean.html` through `s20-pressure-discount-missing.html`. Edit `generate.mjs` first if you change a fixture.

## Serve

From this directory:

```sh
python3 -m http.server 8080
```

Then open `http://localhost:8080/s01-clean.html`, etc. Any static server works.

## Test in the browser

1. Load the unpacked extension.
2. Open the popup and configure an API key (Groq / Google / OpenAI).
3. Open a fixture page.
4. Read the AI verdict: `safe` / `suspicious` / `dangerous`, with confidence and reasons.
5. Between fixtures, open the popup and click **Reset visit counts**.

Important: every fixture shares the registrable domain `localhost`. A visit is counted when a top-level page finishes loading, so visiting all 20 without resetting will cause later pages to skip scanning.

## Expected results

These fixtures are for manual AI validation: load the extension, configure an API key via the setup window, serve the fixtures, and visit each page (resetting visit counts between fixtures) to read the AI verdict (`safe` / `suspicious` / `dangerous`) with confidence and reasons.

Notes:
- `compute-ratings.mjs` is obsolete: it computes ratings with the pre-AI local heuristics (`scoring`/`review`/`signals`/`analyze`) and the deleted `data/blocklist.json`. Do not run it; it will fail.
- AI results depend on the provider and model; the same fixture can return different verdicts/confidence across Groq, Google, and OpenAI.
- All fixtures are `http://` on `localhost` (one registrable domain), so a fresh browser profile and **Reset visit counts** between fixtures are needed to scan all 20.

## Limitations

- Static HTML only: no real countdown timers, blocking overlays, beforeunload traps, or dynamic DOM. Markers are represented by text and class names.
- AI results depend on the provider and model; the same fixture can return different verdicts/confidence across Groq, Google, and OpenAI.
- No blocklist hits: `localhost` is not on any blocklist.
