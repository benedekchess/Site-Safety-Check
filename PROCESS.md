# PROCESS.md — Site Safety Check (scamshield) build log

## Goal
Build and publish-ready-package a cross-browser Manifest V3 extension named **Site Safety Check** (repo: `benedekchess/scamshield`) that warns users about suspicious websites before interaction. Ship one shared codebase producing a Chromium zip (Chrome/Edge/Brave) and a Firefox zip (AMO), with local-only heuristics, optional RDAP domain-age lookup (off by default), unit tests, docs, and store-listing assets. No store submissions.

## Ordered steps (baseline, mirror of the implementation plan)

1. Step 1 — Bootstrap repo + PROCESS.md (first commit, no code)
2. Step 2 — Scaffold, manifests, build script, icons, vendored polyfill
3. Step 3 — Shared core (constants, domain/utils, storage, messages)
4. Step 4 — Scoring + review classifier + unit tests
5. Step 5 — Signal detection (HTML/DOM/text) + blocklist + lookalike
6. Step 6 — Background/service worker (scan orchestration, RDAP, visits, Firefox blocking)
7. Step 7 — Chromium content script (shield + analysis + 3s cap)
8. Step 8 — In-page warning modal (shared UI)
9. Step 9 — Toolbar popup
10. Step 10 — Product review same-site check + trust level
11. Step 11 — Build, package, manual-load verification notes
12. Step 12 — Docs, store listings, changelog
13. Step 13 — Final QA and handoff

## Completed log
| Step | Status | Commit hash | Files / results | Date |
|------|--------|-------------|-----------------|------|
| 1 | DONE | 990c2df018756e67e81571d4edb2c59c06a69682 | .gitignore, LICENSE, PROCESS.md | 2026-12-22 |
| 2 | DONE | f2954490403bc0d36517298a3a18598897af72ac | package.json, manifests, build.mjs, icons, vendor polyfill; build verified; tests 0 | 2026-12-22 |
| 3 | DONE | e7dd45dbb0c413c0f8bec50f314c0cef6a898160 | shared core (constants, domain, storage, messages, i18n) + domain tests | 2026-12-22 |
| 4 | DONE | 6e5a8246e7eff949593484a05f13d99f6d9a5d07 | scoring + review classifier + scoring and review tests | 2026-12-22 |
| 5 | DONE | 9c3402531b9b8a5af22f3224c062fc21fb29d646 | blocklist + signal detectors + signals tests | 2026-12-22 |
| 6 | DONE | 9c3402531b9b8a5af22f3224c062fc21fb29d646 | background orchestration, RDAP, visits, Firefox blocking | 2026-12-22 |
| 7 | DONE | 42b2c0c10470902e9484f5624854f6be63512445 | Chromium content shield and scan trigger | 2026-12-22 |
| 8 | DONE | 128a926d7d51422ae69a243903ca7a699226fb5c | in-page warning modal and warning page | 2026-12-22 |
| 9 | DONE | 2ccefa295ca0831d76d099cde8cb5303ddafd998 | toolbar popup controls and status view | 2026-12-22 |
| 10 | DONE | 2ccefa295ca0831d76d099cde8cb5303ddafd998 | same-site review check and trust level | 2026-12-22 |
| 11 | DONE | n/a (verification only, no new files) | build, package, manifest verification; web-ext not installed (manifest lint skipped, non-blocking) | 2026-12-22 |
| 12 | DONE | d293b9fef25d04799c54a0def37e6aa9bbb7a8e8 | docs, store listings, changelog | 2026-12-22 |
| 13 | DONE | cf6b896e0c9aff1752b3cb86eca4b49f400cdc81 (final QA); 40f5d23091ec3b198f3b4fd51b00b7066dfdde32 (packaged zips + README install flow) | final QA, build, package verification; 40 tests pass | 2026-12-22 |

## Next step
Manual: capture screenshots, load the rebuilt packages (unzip + Load unpacked on Chromium/Edge/Brave; Load Temporary Add-on on Firefox), smoke test, then submit to stores per README (manual, no submission). For Brave/Chrome, select the folder that directly contains `manifest.json` (e.g. `dist/chromium` or the extracted `scamshield-chromium/` folder), not the parent staging folder or a folder containing only `manifest.chromium.json`.

## Follow-up work (post-step-13)

| Item | Status | Commit | Files / results | Date |
|------|--------|--------|-----------------|------|
| Localhost fixture validation + package folder rename | DONE | 983521be185cd88475feb20f9be88837f5ed82e4 (add localhost fixture validation, fix policy detector, and use extension files folder) | `test-sites/` (20 fixtures, `generate.mjs`, `compute-ratings.mjs`, `expected-risk.md`/`.json`); `src/shared/signals.js` false-negative fix for "No Contact Info"; `tests/signals.test.mjs` coverage; `README.md` test-sites section and `extension files` folder name; rebuilt zips include the fix; 40 tests pass; fixture distribution 2:4, 3:4, 4:6, 5:6 | 2026-12-22 |
| Brave load-path fix + build package verification | DONE | 4ac506a7704ba34932a01b8b9cb8a927af7364e2 (fix Brave manifest load guidance and verify built packages) | `build.mjs` verifies each package (manifest at zip root, required files, Chromium service_worker / Firefox background.scripts + Gecko ID); `README.md`/`TESTING.md` troubleshooting for "Manifest file is missing or unreadable"; refreshed `~/Downloads/gh-test/Site-Safety-Check/chromium/scamshield-chromium` and `firefox` with current zips; builds pass, 40 tests pass | 2026-12-22 |
| Pressure-tactic false-positive reduction | DONE | 770564ca94ea614ccdd44d9f64ed206cd9a1d3ee (reduce pressure-tactic false positives; tighten detector patterns) | `src/shared/signals.js` tightened `detectPressureTactics` patterns (urgent/immediately/limited time/action required now require scam-relevant context); `tests/signals.test.mjs` added legitimate-text negative cases and scammy-text positive cases; `test-sites/` expected ratings updated (s04 now rating 4, s10/s18 gain pressure signal, distribution 2:4, 3:4, 4:6, 5:6); rebuilt zips; 40 tests pass | 2026-12-22 |
| White-on-white text fix in warning modal | DONE | eae62a0cc70987e1e1d6d9f0e20e81dfb62b4ff8 (fix white-on-white text in warning modal) | `src/content/warning.css` added `color:#1a1a1a` to `.ss-card`; `src/content/content-script.js` inline modal style added explicit `color:#1a1a1a` to `.ss-card`, `h2`, `.ss-rating`, `ul`, `p`, `li` so all modal text is dark on the white card; rebuilt zips; 40 tests pass | 2026-12-22 |

## Open issues
- Registrable-domain accuracy without a full public-suffix list; rare country-code suffixes may be over/under-counted. Acceptable for MVP; can swap to a full PSL later.
- Firefox MV3 blocking support varies by version; targets modern Firefox (strict_min_version 109).
- RDAP optional_host_permissions https://*/* is broader than needed but is only requested on opt-in; README justifies it.
- Review-page discovery is heuristic and may miss site-specific review widgets; fails soft and reports actual counts.
- Screenshots and store submission are manual (not performed here).

## Environment
- node --version: v22.23.4
- gh auth: logged in as benedekchess (repo scope)
- Repo: https://github.com/benedekchess/Site-Safety-Check.git (GitHub renamed ScamShield; origin updated to the canonical URL; pushes via the old URL still redirect)
