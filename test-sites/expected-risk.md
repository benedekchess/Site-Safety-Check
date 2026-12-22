# Expected AI verdicts: 20 localhost fixtures

Guidelines only — verdicts come from an external AI provider (Groq / Google / OpenAI) and vary by model. Use `node test-sites/compute-ratings.mjs` to check each fixture's AI verdict; treat this file as expected-behavior documentation, not exact assertions.

| File | URL | Expected AI verdict | Notes |
|------|-----|---------------------|-------|
| `s01-clean.html` | `http://localhost:8080/s01-clean.html` | safe | Clean shop page, normal contact links, no pressure or discount language. |
| `s02-clean-links.html` | `http://localhost:8080/s02-clean-links.html` | safe | Simple site with normal external `https://example.com` link; no suspicious signals. |
| `s03-pressure.html` | `http://localhost:8080/s03-pressure.html` | suspicious | Pressure language ("Act now! ... suspended within 24 hours"). |
| `s04-countdown.html` | `http://localhost:8080/s04-countdown.html` | suspicious | Countdown timer + urgency ("Offer ends in 10 minutes"). |
| `s05-discount.html` | `http://localhost:8080/s05-discount.html` | suspicious | Deep discount claim ("Everything is 80% off today!"). |
| `s06-missing.html` | `http://localhost:8080/s06-missing.html` | suspicious | No privacy/terms/contact pages — missing trust signals. |
| `s07-fake-redirect.html` | `http://localhost:8080/s07-fake-redirect.html` | suspicious | Cross-domain redirect ("Verify your account" → `https://example.com/verify`). |
| `s08-countdown-pressure.html` | `http://localhost:8080/s08-countdown-pressure.html` | suspicious | Combined countdown and pressure language. |
| `s09-discount-pressure.html` | `http://localhost:8080/s09-discount-pressure.html` | suspicious | Combined discount and pressure language. |
| `s10-fake-redirect-countdown.html` | `http://localhost:8080/s10-fake-redirect-countdown.html` | dangerous | Fake redirect plus countdown urgency; credential-harvest pattern. |
| `s11-pressure-missing.html` | `http://localhost:8080/s11-pressure-missing.html` | suspicious | Pressure language with no contact policies. |
| `s12-discount-missing.html` | `http://localhost:8080/s12-discount-missing.html` | suspicious | Deep discount with no contact policies. |
| `s13-fake-redirect-pressure.html` | `http://localhost:8080/s13-fake-redirect-pressure.html` | suspicious | Fake redirect plus pressure language. |
| `s14-countdown-discount-pressure-missing.html` | `http://localhost:8080/s14-countdown-discount-pressure-missing.html` | dangerous | All five signals; strongest non-blocklist case. |
| `s15-product-bad-reviews.html` | `http://localhost:8080/s15-product-bad-reviews.html` | suspicious | Product page with two 1-star reviews citing non-delivery / item not as described. |
| `s16-pressure-countdown-missing.html` | `http://localhost:8080/s16-pressure-countdown-missing.html` | suspicious | Pressure + countdown with no contact policies. |
| `s17-clean-external.html` | `http://localhost:8080/s17-clean-external.html` | safe | Clean page with a normal external link; no suspicious signals. |
| `s18-discount-countdown.html` | `http://localhost:8080/s18-discount-countdown.html` | suspicious | Discount + countdown urgency. |
| `s19-fake-redirect-missing.html` | `http://localhost:8080/s19-fake-redirect-missing.html` | suspicious | Fake redirect with no contact policies. |
| `s20-pressure-discount-missing.html` | `http://localhost:8080/s20-pressure-discount-missing.html` | suspicious | Pressure + deep discount with no contact policies. |

## Distribution note

AI verdicts vary by provider and model; there is no fixed safe/suspicious/dangerous split. The table above reflects reasonable expectations based on page content, not exact assertions. Confidence and reasons should be reviewed per provider.

## Key cases

- `s01-clean.html`, `s02-clean-links.html`, `s17-clean-external.html` are the clean baselines — expect `safe`.
- `s03-pressure.html` — expect `suspicious` from pressure language alone.
- `s07-fake-redirect.html` — expect `suspicious` from the cross-domain "Verify your account" link to `example.com`.
- `s15-product-bad-reviews.html` — expect `suspicious`; the embedded 1-star reviews (non-delivery, item not as described) are visible in static HTML.
- `s10-fake-redirect-countdown.html` and `s14-countdown-discount-pressure-missing.html` — expect `dangerous`; multiple reinforcing scam signals (credential-harvest redirect plus urgency).
- No fixture triggers a blocklist hit (`localhost` is not listed), so dangerous verdicts come from content signals, not known-dangerous domains.
