import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..');
const baseUrl = 'http://localhost:8080/';

function loadShared(names) {
  const sandbox = { console, URL, fetch, AbortController, setTimeout, clearTimeout };
  vm.createContext(sandbox);
  for (const name of names) {
    const file = path.join(repoRoot, 'src', 'shared', name + '.js');
    vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox);
  }
  return sandbox.ScamShield;
}

const NS = loadShared(['constants', 'domain', 'scoring', 'review', 'signals', 'analyze']);
const { signals, review, analyze } = NS;
const blocklist = JSON.parse(fs.readFileSync(path.join(repoRoot, 'data', 'blocklist.json'), 'utf8'));

const EXPECTED = {
  's01-clean.html': { rating: 2, signals: [] },
  's02-clean-links.html': { rating: 2, signals: [] },
  's03-pressure.html': { rating: 3, signals: ['pressure'] },
  's04-countdown.html': { rating: 4, signals: ['countdown', 'pressure'] },
  's05-discount.html': { rating: 3, signals: ['largeDiscount'] },
  's06-missing.html': { rating: 2, signals: ['missingPolicies'] },
  's07-fake-redirect.html': { rating: 4, signals: ['fakeRedirect'] },
  's08-countdown-pressure.html': { rating: 4, signals: ['countdown', 'pressure'] },
  's09-discount-pressure.html': { rating: 4, signals: ['largeDiscount', 'pressure'] },
  's10-fake-redirect-countdown.html': { rating: 5, signals: ['fakeRedirect', 'countdown', 'pressure'] },
  's11-pressure-missing.html': { rating: 3, signals: ['pressure', 'missingPolicies'] },
  's12-discount-missing.html': { rating: 4, signals: ['largeDiscount', 'missingPolicies'] },
  's13-fake-redirect-pressure.html': { rating: 5, signals: ['fakeRedirect', 'pressure'] },
  's14-countdown-discount-pressure-missing.html': {
    rating: 5,
    signals: ['countdown', 'largeDiscount', 'pressure', 'missingPolicies'],
  },
  's15-product-bad-reviews.html': {
    rating: 3,
    signals: ['reviewWarning'],
    trust: 'Low',
  },
  's16-pressure-countdown-missing.html': {
    rating: 5,
    signals: ['pressure', 'countdown', 'missingPolicies'],
  },
  's17-clean-external.html': { rating: 2, signals: [] },
  's18-discount-countdown.html': { rating: 5, signals: ['countdown', 'largeDiscount', 'pressure'] },
  's19-fake-redirect-missing.html': { rating: 4, signals: ['fakeRedirect', 'missingPolicies'] },
  's20-pressure-discount-missing.html': {
    rating: 5,
    signals: ['pressure', 'largeDiscount', 'missingPolicies'],
  },
};

const files = fs.readdirSync(here).filter((f) => f.endsWith('.html')).sort();
assert.deepStrictEqual([...files].sort(), [...Object.keys(EXPECTED)].sort(), 'fixture set changed; update EXPECTED');

const results = files.map((file) => {
  const html = fs.readFileSync(path.join(here, file), 'utf8');
  const url = baseUrl + file;
  const domFacts = signals.domFactsFromHtml(html);
  const productPage = signals.detectProductPage(domFacts);
  const reviewSummary = productPage ? review.summarizeReviews(signals.extractReviewSnippets(html)) : null;
  const analysis = analyze.analyzePage({ url, html, domFacts, blocklist, reviewSummary });
  const expected = EXPECTED[file];
  const actualSignals = Object.keys(analysis.signals).filter((k) => analysis.signals[k]).sort();
  const expectedSignals = ['httpsMissing', ...expected.signals].sort();
  assert.deepStrictEqual(actualSignals, expectedSignals, file + ': unexpected signal set');
  assert.strictEqual(analysis.score.rating, expected.rating, file + ': rating');
  if (expected.trust) assert.strictEqual(analysis.trust, expected.trust, file + ': trust');
  const recomputed = NS.scoring.scoreSignals(analysis.signals);
  assert.strictEqual(recomputed.points, analysis.score.points, file + ': points recompute');
  assert.strictEqual(recomputed.rating, analysis.score.rating, file + ': rating recompute');
  return {
    file,
    url,
    points: analysis.score.points,
    rating: analysis.score.rating,
    label: analysis.score.label,
    signals: analysis.signals,
    reasons: analysis.score.reasons,
    productPage,
    trust: analysis.trust,
    review: reviewSummary,
  };
});

const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
for (const r of results) distribution[r.rating] += 1;

const json = {
  generatedBy: 'test-sites/compute-ratings.mjs',
  baseUrl,
  note: 'All fixtures are http://localhost, so httpsMissing adds 2 points and the minimum possible rating is 2. localhost counts as one registrable domain; reset visits between sites in a real browser session (MAX_VISITS_BEFORE_TRUST = 5).',
  summary: {
    count: results.length,
    distribution,
    minRating: Math.min(...results.map((r) => r.rating)),
    maxRating: Math.max(...results.map((r) => r.rating)),
  },
  results,
};

const signalList = (r) => Object.keys(r.signals).filter((k) => r.signals[k]).join(', ') || 'none';
const reviewCell = (r) => {
  if (!r.review) return '—';
  const bits = [r.review.trust + ' trust', r.review.oneStar + ' one-star / ' + r.review.twoStar + ' two-star'];
  if (r.review.warning) bits.push('warning');
  return bits.join('; ');
};

const md = [
  '# Expected risk: 20 localhost fixtures',
  '',
  'Generated by `node test-sites/compute-ratings.mjs` from the same shared modules the extension uses (`src/shared/`).',
  '',
  'All pages are served over `http://` on `localhost`, so `httpsMissing` (+2) applies to every fixture and the minimum possible rating is 2. `localhost` is one registrable domain; the extension scans only the first 5 visits per domain, so reset visit counts in the popup between fixtures when testing in a browser.',
  '',
  '| File | URL | Rating | Points | Signals | Product / review |',
  '|------|-----|--------|--------|---------|------------------|',
  ...results.map((r) => '| `' + r.file + '` | `' + r.url + '` | ' + r.rating + ' — ' + r.label + ' | ' + r.points + ' | ' + signalList(r) + ' | ' + (r.productPage ? 'product; ' + reviewCell(r) : '—') + ' |'),
  '',
  '## Distribution',
  '',
  '- Rating 1: ' + distribution[1],
  '- Rating 2: ' + distribution[2],
  '- Rating 3: ' + distribution[3],
  '- Rating 4: ' + distribution[4],
  '- Rating 5: ' + distribution[5],
  '',
  '## Key cases',
  '',
  '- `s01-clean.html`, `s02-clean-links.html`, `s06-missing.html`, `s17-clean-external.html` are rating 2 only because of the missing HTTPS signal; `s06` also has missing policies.',
  '- `s15-product-bad-reviews.html` is rating 3 with **Low** trust: both embedded 1-star reviews mention non-delivery/mismatch, so the complaint rate is 100% and `reviewWarning` adds 2 points.',
  '- The five-signal combinations (`s14`) reach 11 points; the page alone does not need a blocklist hit to reach rating 5.',
  '- No fixture hits the local blocklist, so rating 5 comes from accumulated signals, not a known-dangerous domain.',
  '',
];
fs.writeFileSync(path.join(here, 'expected-risk.json'), JSON.stringify(json, null, 2) + '\n');
fs.writeFileSync(path.join(here, 'expected-risk.md'), md.join('\n'));

console.log('Analyzed ' + results.length + ' fixtures.');
console.log('Distribution: ' + Object.entries(distribution).filter(([, n]) => n).map(([r, n]) => r + ':' + n).join(' '));
console.log('Wrote expected-risk.json and expected-risk.md.');