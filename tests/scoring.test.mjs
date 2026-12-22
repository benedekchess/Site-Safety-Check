import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

function loadShared(names) {
  const sandbox = { console, URL };
  vm.createContext(sandbox);
  for (const name of names) {
    const file = path.join(process.cwd(), 'src', 'shared', name + '.js');
    const code = fs.readFileSync(file, 'utf8');
    vm.runInContext(code, sandbox);
  }
  return sandbox.ScamShield;
}

const NS = loadShared(['constants', 'domain', 'storage', 'messages', 'i18n-text', 'scoring', 'review']);
const { scoring, review, constants } = NS;

test('scoring.ratingForPoints band boundaries', (t) => {
  const cases = [[0,1],[1,1],[2,2],[3,2],[4,3],[5,3],[6,4],[7,4],[8,5],[9,5],[100,5]];
  for (const [points, expected] of cases) {
    assert.strictEqual(scoring.ratingForPoints(points), expected, 'points ' + points);
  }
});

test('scoring.labelForRating', (t) => {
  assert.strictEqual(scoring.labelForRating(1), 'Safe');
  assert.strictEqual(scoring.labelForRating(2), 'Slightly suspicious');
  assert.strictEqual(scoring.labelForRating(3), 'Suspicious');
  assert.strictEqual(scoring.labelForRating(4), 'Very suspicious');
  assert.strictEqual(scoring.labelForRating(5), 'Very suspicious, known dangerous');
});

test('scoring.scoreSignals individual contributions', (t) => {
  const single = {
    httpsMissing: 2,
    blocklist: 100,
    lookalike: 3,
    randomOrHyphenated: 2,
    countdown: 3,
    fakeRedirect: 4,
    obstructiveScript: 4,
    pressure: 2,
    missingPolicies: 1,
    largeDiscount: 3,
    youngDomain: 2,
    reviewWarning: 2,
  };
  for (const [key, expectedPoints] of Object.entries(single)) {
    const result = scoring.scoreSignals({ [key]: true });
    assert.strictEqual(result.points, expectedPoints, key + ' points');
    assert.strictEqual(result.points, constants.SCORE[key], key + ' matches constant');
    assert.ok(result.reasons.length > 0, key + ' has a reason');
  }
});

test('scoring.scoreSignals sums multiple signals', (t) => {
  const r = scoring.scoreSignals({ httpsMissing: true, countdown: true });
  assert.strictEqual(r.points, 5);
  assert.strictEqual(r.rating, 3);
});

test('scoring.scoreSignals blocklist forces rating 5', (t) => {
  const r = scoring.scoreSignals({ blocklist: true, httpsMissing: true, pressure: true });
  assert.strictEqual(r.rating, 5);
  assert.strictEqual(r.label, 'Very suspicious, known dangerous');
  assert.ok(r.reasons.some((x) => x.includes('known dangerous')), 'blocklist reason present');
});

test('scoring.scoreSignals empty', (t) => {
  const r = scoring.scoreSignals({});
  assert.strictEqual(r.points, 0);
  assert.strictEqual(r.rating, 1);
  assert.strictEqual(r.label, 'Safe');
  assert.strictEqual(r.reasons.length, 0);
});

test('review.classifyReviewText non-delivery', (t) => {
  const c = review.classifyReviewText('My order never arrived and the package is lost in transit.');
  assert.strictEqual(c.nonDelivery, true);
  assert.strictEqual(c.mismatch, false);
  assert.ok(c.matchedPhrases.length > 0);
});

test('review.classifyReviewText mismatch', (t) => {
  const c = review.classifyReviewText('The item was fake and not as described.');
  assert.strictEqual(c.mismatch, true);
  assert.strictEqual(c.nonDelivery, false);
  assert.ok(c.matchedPhrases.length > 0);
});

test('review.classifyReviewText neither', (t) => {
  const c = review.classifyReviewText('Great product, fast shipping, highly recommend.');
  assert.strictEqual(c.nonDelivery, false);
  assert.strictEqual(c.mismatch, false);
  assert.strictEqual(c.matchedPhrases.length, 0);
});

test('review.summarizeReviews empty', (t) => {
  const s = review.summarizeReviews([]);
  assert.strictEqual(s.total, 0);
  assert.strictEqual(s.oneStar, 0);
  assert.strictEqual(s.twoStar, 0);
  assert.strictEqual(s.complaints, 0);
  assert.strictEqual(s.complaintRate, 0);
  assert.strictEqual(s.trust, 'Unknown');
  assert.strictEqual(s.warning, false);
  assert.ok(s.summary.includes('No product reviews'));
});

test('review.summarizeReviews all complaints low trust', (t) => {
  const reviews = [];
  for (let i = 0; i < 10; i++) reviews.push({ rating: 1, text: 'never arrived' });
  const s = review.summarizeReviews(reviews);
  assert.strictEqual(s.total, 10);
  assert.strictEqual(s.oneStar, 10);
  assert.strictEqual(s.complaints, 10);
  assert.strictEqual(s.complaintRate, 1);
  assert.strictEqual(s.trust, 'Low');
  assert.strictEqual(s.warning, true);
});

test('review.summarizeReviews medium trust threshold', (t) => {
  const reviews = [];
  for (let i = 0; i < 20; i++) reviews.push({ rating: 1, text: 'great' });
  for (let i = 0; i < 20; i++) reviews.push({ rating: 2, text: 'not as described' });
  const s = review.summarizeReviews(reviews);
  assert.strictEqual(s.total, 40);
  assert.strictEqual(s.oneStar, 20);
  assert.strictEqual(s.twoStar, 20);
  assert.strictEqual(s.complaints, 20);
  assert.strictEqual(s.complaintRate, 0.5);
  assert.strictEqual(s.trust, 'Low');
});

test('review.summarizeReviews 25 percent warning boundary', (t) => {
  const reviews = [];
  for (let i = 0; i < 24; i++) reviews.push({ rating: 1, text: 'great' });
  for (let i = 0; i < 8; i++) reviews.push({ rating: 1, text: 'never arrived' });
  const s = review.summarizeReviews(reviews);
  assert.strictEqual(s.total, 32);
  assert.strictEqual(s.complaints, 8);
  assert.strictEqual(s.complaintRate, 0.25);
  assert.strictEqual(s.trust, 'Low');
  assert.strictEqual(s.warning, true);
});

test('review.summarizeReviews partial count reporting', (t) => {
  const s = review.summarizeReviews([{ rating: 1, text: 'x' }, { rating: 2, text: 'y' }]);
  assert.strictEqual(s.summary, 'Checked 1 one-star and 1 two-star reviews.');
  assert.strictEqual(s.trust, 'High');
});
