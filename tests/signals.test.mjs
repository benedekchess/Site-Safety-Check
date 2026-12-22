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

const NS = loadShared(['constants', 'domain', 'storage', 'messages', 'i18n-text', 'scoring', 'review', 'signals']);
const { signals, domain } = NS;

test('signals.detectHttps', (t) => {
  assert.strictEqual(signals.detectHttps('https://example.com'), true);
  assert.strictEqual(signals.detectHttps('http://example.com'), false);
});

test('signals.detectBlocklist', (t) => {
  const blocklist = { version: 1, updated: '2026-12-22', domains: ['scam-example.invalid', 'danger-store.invalid'] };
  assert.strictEqual(signals.detectBlocklist('scam-example.invalid', blocklist), true);
  assert.strictEqual(signals.detectBlocklist('www.scam-example.invalid', blocklist), true);
  assert.strictEqual(signals.detectBlocklist('safe.com', blocklist), false);
  assert.strictEqual(signals.detectBlocklist('example.com', null), false);
});

test('signals.detectLookalike', (t) => {
  assert.strictEqual(signals.detectLookalike('paypal.com').lookalike, false);
  assert.strictEqual(signals.detectLookalike('google.com').lookalike, false);
  assert.strictEqual(signals.detectLookalike('paypai.com').lookalike, true);
  assert.strictEqual(signals.detectLookalike('paypal-secure.com').lookalike, true);
  assert.strictEqual(signals.detectLookalike('paypalsecure.com').lookalike, true);
  assert.strictEqual(signals.detectLookalike('paypal.com.evil.tk').lookalike, true);
  assert.strictEqual(signals.detectLookalike('microsoft.com').lookalike, false);
});

test('signals.detectCountdown', (t) => {
  assert.strictEqual(signals.detectCountdown('Huge sale! Offer ends in 10 minutes.', {}), true);
  assert.strictEqual(signals.detectCountdown('Expires in 2 hours.', {}), true);
  assert.strictEqual(signals.detectCountdown('Last chance to buy.', {}), true);
  assert.strictEqual(signals.detectCountdown('Great product, fast shipping.', {}), false);
  assert.strictEqual(signals.detectCountdown('', { timerElements: 3 }), false);
  assert.strictEqual(signals.detectCountdown('countdown timer running', { timerElements: 1 }), true);
});

test('signals.detectFakeRedirectButtons', (t) => {
  const links = [
    { text: 'Verify your account', url: 'https://evil-example.invalid/verify' },
    { text: 'Update your payment', url: 'https://safe.example.com/pay' },
    { text: 'Click here to continue', url: 'https://different-domain.invalid/x' },
    { text: 'Read more', url: 'https://safe.example.com/more' },
  ];
  const r = signals.detectFakeRedirectButtons(links, 'https://safe.example.com/');
  assert.strictEqual(r.count, 2);
  assert.strictEqual(r.matches[0].text, 'Verify your account');
});

test('signals.detectObstructiveScript', (t) => {
  assert.strictEqual(signals.detectObstructiveScript({ fullscreenOverlay: true }), true);
  assert.strictEqual(signals.detectObstructiveScript({ beforeUnload: true }), true);
  assert.strictEqual(signals.detectObstructiveScript({}), false);
  assert.strictEqual(signals.detectObstructiveScript(null), false);
});

 test('signals.detectPressureTactics', (t) => {
  assert.strictEqual(signals.detectPressureTactics('Act now! Your account will be suspended within 24 hours.'), true);
  assert.strictEqual(signals.detectPressureTactics('Urgent: immediate action required.'), true);
  assert.strictEqual(signals.detectPressureTactics('Great product, fast shipping.'), false);
  assert.strictEqual(signals.detectPressureTactics('Urgent care clinic open late.'), false);
  assert.strictEqual(signals.detectPressureTactics('Please reply immediately if you have questions.'), false);
  assert.strictEqual(signals.detectPressureTactics('Hurry up and finish your homework.'), false);
  assert.strictEqual(signals.detectPressureTactics('For immediate release to the press.'), false);
  assert.strictEqual(signals.detectPressureTactics('Limited time offer ends in 24 hours.'), true);
  assert.strictEqual(signals.detectPressureTactics('Urgent: verify your account immediately.'), true);
  assert.strictEqual(signals.detectPressureTactics('Action required: update your payment method.'), true);
});

test('signals.detectMissingPolicies', (t) => {
  assert.strictEqual(signals.detectMissingPolicies([{ text: 'Privacy Policy', url: '/privacy' }], ''), false);
  assert.strictEqual(signals.detectMissingPolicies([{ text: 'Home', url: '/' }], ''), true);
  assert.strictEqual(signals.detectMissingPolicies([], 'See our terms of service here.'), false);
  assert.strictEqual(signals.detectMissingPolicies([], 'No legal info.'), true);
  assert.strictEqual(signals.detectMissingPolicies([], 'No Contact Info here.'), true);
  assert.strictEqual(signals.detectMissingPolicies([], 'Contact us today.'), false);
  assert.strictEqual(signals.detectMissingPolicies([{ text: 'Contact', url: '/contact' }], ''), false);
});

test('signals.detectLargeDiscount', (t) => {
  assert.strictEqual(signals.detectLargeDiscount('Everything 80% off!', {}), true);
  assert.strictEqual(signals.detectLargeDiscount('Up to 90% off today.', {}), true);
  assert.strictEqual(signals.detectLargeDiscount('50% off sale.', {}), false);
  assert.strictEqual(signals.detectLargeDiscount('Huge discount on all items.', {}), true);
  assert.strictEqual(signals.detectLargeDiscount('Normal prices.', {}), false);
  assert.strictEqual(signals.detectLargeDiscount('', { discountPercent: 85 }), true);
});

test('signals.detectProductPage', (t) => {
  assert.strictEqual(signals.detectProductPage({ hasAddToCart: true }), true);
  assert.strictEqual(signals.detectProductPage({ hasCheckout: true }), true);
  assert.strictEqual(signals.detectProductPage({ hasPrice: true, hasCurrency: true }), true);
  assert.strictEqual(signals.detectProductPage({ hasProductSchema: true }), true);
  assert.strictEqual(signals.detectProductPage({}), false);
});

test('signals.extractReviewSnippets', (t) => {
  const html = '<script type="application/ld+json">{ "reviewRating": { "@value": 1 }, "reviewBody": "never arrived" }</script>';
  const snippets = signals.extractReviewSnippets(html);
  assert.strictEqual(snippets.length, 1);
  assert.strictEqual(snippets[0].rating, 1);
  assert.ok(snippets[0].text.includes('never arrived'));
});

test('signals.collectSameSiteReviewLinks', (t) => {
  const html = '<a href="/reviews">Reviews</a><a href="https://evil-store.invalid/reviews">Other</a><a href="/contact">Contact</a>';
  const links = signals.collectSameSiteReviewLinks(html, 'https://example.com/page', 10);
  assert.strictEqual(links.length, 1);
  assert.ok(links[0].endsWith('/reviews'));
});

test('domain.looksRandomOrHyphenated via signals namespace', (t) => {
  assert.strictEqual(domain.looksRandomOrHyphenated('example.com'), false);
  assert.strictEqual(domain.looksRandomOrHyphenated('a1b2c3d4.com'), true);
});
