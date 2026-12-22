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

const NS = loadShared(['constants', 'review']);
const { review } = NS;

test('review.classifyReviewText detects non-delivery phrases', (t) => {
  const c = review.classifyReviewText('It never arrived and delivery did not happen.');
  assert.strictEqual(c.nonDelivery, true);
  assert.ok(c.matchedPhrases.includes('never arrived'));
  assert.ok(c.matchedPhrases.includes('delivery did not happen'));
});

test('review.classifyReviewText detects mismatch phrases', (t) => {
  const c = review.classifyReviewText('Fake item, not as described, wrong item.');
  assert.strictEqual(c.mismatch, true);
  assert.ok(c.matchedPhrases.includes('fake'));
  assert.ok(c.matchedPhrases.includes('not as described'));
  assert.ok(c.matchedPhrases.includes('wrong item'));
});

test('review.classifyReviewText is case-insensitive', (t) => {
  const c = review.classifyReviewText('NEVER ARRIVED');
  assert.strictEqual(c.nonDelivery, true);
});

test('review.classifyReviewText empty', (t) => {
  const c = review.classifyReviewText('');
  assert.strictEqual(c.nonDelivery, false);
  assert.strictEqual(c.mismatch, false);
  assert.strictEqual(c.matchedPhrases.length, 0);
});

test('review.summarizeReviews trust levels high medium low', (t) => {
  const high = review.summarizeReviews([{ rating: 1, text: 'great' }, { rating: 2, text: 'ok' }]);
  assert.strictEqual(high.trust, 'High');
  assert.strictEqual(high.warning, false);

  const med = review.summarizeReviews([
    { rating: 1, text: 'great' }, { rating: 1, text: 'great' },
    { rating: 1, text: 'great' }, { rating: 1, text: 'great' },
    { rating: 1, text: 'great' }, { rating: 1, text: 'great' },
    { rating: 1, text: 'great' }, { rating: 1, text: 'great' },
    { rating: 1, text: 'great' }, { rating: 1, text: 'not as described' },
  ]);
  assert.strictEqual(med.total, 10);
  assert.strictEqual(med.complaints, 1);
  assert.strictEqual(med.complaintRate, 0.10);
  assert.strictEqual(med.trust, 'Medium');
  assert.strictEqual(med.warning, false);

  const low = review.summarizeReviews([
    { rating: 1, text: 'never arrived' }, { rating: 1, text: 'never arrived' },
    { rating: 1, text: 'never arrived' }, { rating: 1, text: 'great' },
  ]);
  assert.strictEqual(low.complaintRate, 0.75);
  assert.strictEqual(low.trust, 'Low');
  assert.strictEqual(low.warning, true);
});

test('review.summarizeReviews targets constants', (t) => {
  const oneStar = [];
  for (let i = 0; i < review.TARGET_ONE_STAR; i++) oneStar.push({ rating: 1, text: 'great' });
  const twoStar = [];
  for (let i = 0; i < review.TARGET_TWO_STAR; i++) twoStar.push({ rating: 2, text: 'great' });
  const s = review.summarizeReviews([...oneStar, ...twoStar]);
  assert.strictEqual(s.oneStar, review.TARGET_ONE_STAR);
  assert.strictEqual(s.twoStar, review.TARGET_TWO_STAR);
  assert.strictEqual(s.total, review.TARGET_ONE_STAR + review.TARGET_TWO_STAR);
});
