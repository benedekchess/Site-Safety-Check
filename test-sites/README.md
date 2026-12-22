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

Run the AI verdict checker:

```sh
node test-sites/compute-ratings.mjs
```

It writes `expected-risk.json` and `expected-risk.md`, listing each fixture's expected AI verdict and notes. Because results come from an external AI provider, these are guidelines, not exact assertions; compare against the key cases below.

## Limitations

- Static HTML only: no real countdown timers, blocking overlays, beforeunload traps, or dynamic DOM. Markers are represented by text and class names.
- AI results depend on the provider and model; the same fixture can return different verdicts/confidence across Groq, Google, and OpenAI.
- No blocklist hits: `localhost` is not on any blocklist.
- All pages are `http://` on `localhost`.
