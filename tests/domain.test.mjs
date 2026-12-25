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

const NS = loadShared(['constants', 'domain', 'storage', 'messages', 'i18n-text']);
const { domain } = NS;

test('domain.isHttpUrl accepts http and https only', (t) => {
  assert.strictEqual(domain.isHttpUrl('https://example.com'), true);
  assert.strictEqual(domain.isHttpUrl('http://example.com'), true);
  assert.strictEqual(domain.isHttpUrl('ftp://example.com'), false);
  assert.strictEqual(domain.isHttpUrl('chrome://settings'), false);
  assert.strictEqual(domain.isHttpUrl('about:blank'), false);
  assert.strictEqual(domain.isHttpUrl('moz-extension://x'), false);
  assert.strictEqual(domain.isHttpUrl('not-a-url'), false);
});

test('domain.isScannableUrl rejects non-http and internal pages', (t) => {
  assert.strictEqual(domain.isScannableUrl('https://example.com/'), true);
  assert.strictEqual(domain.isScannableUrl('http://example.com/'), true);
  assert.strictEqual(domain.isScannableUrl('chrome://settings'), false);
  assert.strictEqual(domain.isScannableUrl('about:blank'), false);
  assert.strictEqual(domain.isScannableUrl('moz-extension://x'), false);
  assert.strictEqual(domain.isScannableUrl('file:///x'), false);
});

test('domain.getRegistrableDomain extracts eTLD+1', (t) => {
  assert.strictEqual(domain.getRegistrableDomain('https://www.example.com/path'), 'example.com');
  assert.strictEqual(domain.getRegistrableDomain('https://sub.deep.example.co.uk/x'), 'example.co.uk');
  assert.strictEqual(domain.getRegistrableDomain('https://foo.bar.example.com'), 'example.com');
  assert.strictEqual(domain.getRegistrableDomain('http://localhost:3000/'), 'localhost');
  assert.strictEqual(domain.getRegistrableDomain('https://192.168.1.1/'), '192.168.1.1');
  assert.strictEqual(domain.getRegistrableDomain('https://example.org'), 'example.org');
  assert.strictEqual(domain.getRegistrableDomain('https://www.amazon.co.jp/x'), 'amazon.co.jp');
  assert.strictEqual(domain.getRegistrableDomain('not-a-url'), 'not-a-url');
});

test('domain.normalizeDomain lowercases', (t) => {
  assert.strictEqual(domain.normalizeDomain('Example.COM'), 'example.com');
  assert.strictEqual(domain.normalizeDomain('example.com.'), 'example.com');
});

test('domain.firstLabel returns registrable label', (t) => {
  assert.strictEqual(domain.firstLabel('https://www.example.com/path'), 'example');
  assert.strictEqual(domain.firstLabel('https://sub.example.co.uk/x'), 'example');
});

test('domain.looksRandomOrHyphenated flags suspicious SLDs', (t) => {
  assert.strictEqual(domain.looksRandomOrHyphenated('example.com'), false);
  assert.strictEqual(domain.looksRandomOrHyphenated('a1b2c3d4.com'), true);
  assert.strictEqual(domain.looksRandomOrHyphenated('my-shop-123-store.com'), true);
  assert.strictEqual(domain.looksRandomOrHyphenated('deadbeefcafe1234.com'), true);
  assert.strictEqual(domain.looksRandomOrHyphenated('co.uk'), false);
});

test('storage functions fail open without browser', async (t) => {
  const { storage } = NS;
  assert.strictEqual(await storage.getVisitCount('example.com'), 0);
  assert.strictEqual(await storage.isSkipped('example.com'), false);
  const res = await storage.incrementVisit('example.com');
  assert.strictEqual(res, 1);
  const skips = await storage.listSkipDomains();
  assert.strictEqual(skips.domains.length, 0);
  assert.strictEqual((await storage.addSkip('x.com')).ok, true);
  assert.strictEqual(await storage.isSkipped('x.com'), false);
});

test('domain.isSearchPage skips search engines only', () => {
  for (const url of ['https://www.google.com/search?q=shoes', 'https://google.hu/', 'https://www.bing.com/search?q=a',
    'https://duckduckgo.com/?q=a', 'https://search.brave.com/search?q=a', 'https://search.yahoo.com/search?p=a']) {
    assert.strictEqual(domain.isSearchPage(url), true, url);
  }
  for (const url of ['https://example.com/search?q=a', 'https://sites.google.com/view/x', 'https://google.com.evil.com/search',
    'https://google.cm/', 'https://www.google.com/url?q=x', 'chrome://newtab']) {
    assert.strictEqual(domain.isSearchPage(url), false, url);
  }
});
