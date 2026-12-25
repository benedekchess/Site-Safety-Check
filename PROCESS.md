# PROCESS.md — Site Safety Check (scamshield) build log

## Goal
Build and publish-ready-package a cross-browser Manifest V3 extension named **Site Safety Check** (repo: `benedekchess/Site-Safety-Check`) that warns users about suspicious websites using AI-powered safety scanning. Ship one shared codebase producing a Chromium zip (Chrome/Edge/Brave) and a Firefox zip (AMO), with user-configured API key (Groq/Google), AI-based page analysis, unit tests, docs, and store-listing assets. No store submissions.

## Ordered steps (baseline, mirror of the implementation plan)

1. Step 1 — Bootstrap repo + PROCESS.md (first commit, no code)
2. Step 2 — Scaffold, manifests, build script, icons, vendored polyfill
3. Step 3 — Shared core (constants, domain/utils, storage, messages)
4. Step 4 — AI scan client + provider endpoints + unit tests
5. Step 5 — Background service worker (AI API orchestration, visits, skip list)
6. Step 6 — Content script (shield, page data collection, AI scan trigger, warning modal)
7. Step 7 — Popup (API key setup, provider selection, last result, skip manager)
8. Step 8 — Build, package, manifest verification
9. Step 9 — Docs, store listings, changelog
10. Step 10 — Final QA and handoff

## Completed log

| Step | Status | Commit hash | Files / results | Date |
|------|--------|-------------|-----------------|------|
| 1 | DONE | 990c2df018756e67e81571d4edb2c59c06a69682 | .gitignore, LICENSE, PROCESS.md | 2026-12-22 |
| 2 | DONE | f2954490403bc0d36517298a3a18598897af72ac | package.json, manifests, build.mjs, icons, vendor polyfill; build verified; tests 0 | 2026-12-22 |
| 3 | DONE | e7dd45dbb0c413c0f8bec50f314c0cef6a898160 | shared core (constants, domain, storage, messages, i18n) + domain tests | 2026-12-22 |
| 4 | DONE | 770564ca94ea614ccdd44d9f64ed206cd9a1d3ee | AI scan client (ai.js), provider endpoints (Groq/Google/OpenAI), verdict-to-rating mapping, ai tests | 2026-12-22 |
| 5 | DONE | b0ae7247704ba34932a01b8b9cb8a927af7364e2 | background service worker (AI API orchestration, visits, skip list, API key settings) | 2026-12-22 |
| 6 | DONE | eae62a0cc70987e1e1d6d9f0e20e81dfb62b4ff8 | content script (shield, page data collection, AI scan trigger, warning modal, no-API-key modal) | 2026-12-22 |
| 7 | DONE | 774390e (white text fix) + AI redesign | popup (API key input, provider dropdown, model, enable toggle, Save/Test/Remove, last result, skip manager) | 2026-12-22 |
| 8 | DONE | AI redesign | build.mjs updated (ai.js replaces scoring.js, removed blocklist from REQUIRED_FILES); manifests updated (removed webRequestBlocking, updated descriptions); build verified; 16 tests pass | 2026-12-22 |
| 9 | DONE | AI redesign | README.md, PROCESS.md, TESTING.md, CHANGELOG.md, store-listings/*.md (3), test-sites/README.md, test-sites/expected-risk.md all rewritten for AI-based detection | 2026-12-22 |
| 10 | DONE | AI redesign | final QA, build, package verification; 16 tests pass; old heuristic files (scoring.js, review.js, signals.js, analyze.js, blocklist.json) removed | 2026-12-22 |
| 11 | DONE | setup window integration | Added setup/setup.html, setup/setup.css, setup/setup.js; background onInstalled opens setup on install + OPEN_SETUP message handler; popup renderApiKeySection + open-setup button; build.mjs REQUIRED_FILES includes setup files; manifests bumped to 0.3.0; README/TESTING/CHANGELOG/store-listings updated to document setup window; build verified (both targets), 16 tests pass; user test folder refreshed with new zips | 2026-12-23 |

## Next step
- Manual QA: capture screenshots (popup with/without API key, setup window, warning modal, shield), load the rebuilt packages (unzip + Load unpacked on Chromium/Edge/Brave; Load Temporary Add-on on Firefox), configure an API key via the new setup window, smoke test AI scanning, then submit to stores per README (manual, no submission). For Brave/Chrome, select the folder that directly contains `manifest.json` (e.g. `dist/chromium` or the extracted `scamshield-chromium/` folder), not the parent staging folder.
- 20-site validation: run `node test-sites/generate.mjs`, create/fix `test-sites/compute-ratings.mjs` without `data/blocklist.json` (deleted), verify ratings/distribution, add root README section, commit/push.

## Follow-up work (post-step-10)

| Item | Status | Commit | Files / results | Date |
|------|--------|--------|-----------------|------|
| AI-based detection redesign | DONE | AI redesign commits | Replaced local-heuristic scoring with AI-powered scanning via user-configured API key; providers: Groq, Google, OpenAI; popup API key setup; removed blocklist/lookalike/pressure/discount/review/RDAP logic; removed Firefox webRequestBlocking; 16 tests pass | 2026-12-22 |
| First-run setup window integration | DONE | this commit | Added setup window (setup.html/css/js), auto-open on install via onInstalled, OPEN_SETUP message + popup button; build REQUIRED_FILES includes setup files; manifests v0.3.0; docs updated; both packages verified, 16 tests pass; user test folder refreshed | 2026-12-23 |
| Fix API key recognition (0.3.1) | DONE | this commit | Popup key field now editable (was readonly mask) so Test/Save work on a saved key and can replace it; popup always shows key field; Google provider fixed to x-goog-api-key header + per-model endpoint + systemInstruction; added missing SET_DOMAIN_AGE_ENABLED background handler; 19 tests pass incl. new provider-config regression tests | 2026-12-23 |
| Fix AI API access + error detail (0.3.2) | DONE | this commit | Root cause of "key not recognised" for ALL providers: host_permissions was empty and optional https://*/* was never requested, so the service worker could not reach the API hosts. Added required host_permissions for the 3 API hosts; improved errors to include provider status+message (401 vs network/CORS) and added tests; 21 tests pass | 2026-12-23 |
| Fix Groq model + fallback (0.3.3) | DONE | this commit | Groq deprecated llama-3.3-70b-versatile (404). Default model changed to openai/gpt-oss-20b (valid, free); added callAIApiWithModelFallback that retries with the provider default on 404 model-not-found and persists the corrected model (self-heals saved deprecated model); non-model errors not retried; 24 tests pass | 2026-12-23 |
| Remove OpenAI provider (0.3.4) | DONE | this commit | Removed OpenAI from PROVIDERS, popup provider list, setup list, i18n, and tests (no free tier); removed api.openai.com from host_permissions; Groq + Google remain | 2026-12-23 |
| Safe-site confirmation popup (0.3.5) | DONE | this commit | Content script now shows a confirmation modal on safe results (rating 1) so users know the site was tested; rating + Safe + summary + OK button/dismiss on Escape; warning modal unchanged for rating 2+; i18n safeTitle/safeBody/safeButton added; build verified, 24 tests pass | 2026-12-25 |
| Colored popups + position setting (0.3.6) | DONE | this commit | Modals color-coded green/orange/red by rating; position setting (top-left/top-center/top-right) stored via GET_POSITION/SET_POSITION and applied to all in-page modals; i18n position strings; build verified, 24 tests pass | 2026-12-25 |

| Remove position setting (0.3.7) | DONE | this commit | Popup position now always top-center; removed POSITION_STORAGE_KEY/DEFAULT_POSITION, getPosition/setPosition, GET_POSITION/SET_POSITION, position UI/handlers/i18n strings; content script hardcodes top-center; manifests v0.3.7; 24 tests pass, build verified | 2026-12-25 |

## Open issues
- AI scanning accuracy depends on the provider and model; false positives/negatives possible.
- API key is stored in `storage.local` (not encrypted); provider's privacy policy applies to page content sent for analysis.
- No offline scanning: AI API requires network access.
- Screenshots and store submission are manual (not performed here).

## Environment
- node --version: v22.23.4
- gh auth: logged in as benedekchess (repo scope)
- Repo: https://github.com/benedekchess/Site-Safety-Check.git (GitHub renamed ScamShield; origin updated to the canonical URL; pushes via the old URL still redirect)
