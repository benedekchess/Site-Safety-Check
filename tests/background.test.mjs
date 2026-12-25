import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

test('a site is scanned once and its popup is shown once', async () => {
  let calls = 0;
  const data = { apiKey: 'k', apiProvider: 'groq', aiScanEnabled: true };
  const area = (store) => ({ get: async (k) => ({ [k]: store[k] }), set: async (o) => { Object.assign(store, o); } });
  let onMessage;
  const sandbox = {
    console, URL, AbortController, setTimeout, clearTimeout,
    fetch: async () => {
      calls++;
      const verdict = calls === 1 ? 'safe' : 'dangerous';
      return { ok: true, json: async () => ({ choices: [{ message: { content: `{"verdict":"${verdict}","confidence":90}` } }] }) };
    },
    browser: {
      storage: { local: area(data), session: area({}), onChanged: { addListener() {} } },
      runtime: { onMessage: { addListener: (f) => { onMessage = f; } } },
      webNavigation: { onCompleted: { addListener() {} } },
    },
  };
  vm.createContext(sandbox);
  for (const f of ['shared/constants', 'shared/domain', 'shared/storage', 'shared/messages', 'shared/ai', 'background/background']) {
    vm.runInContext(fs.readFileSync(`src/${f}.js`, 'utf8'), sandbox);
  }
  sandbox.ScamShield.background.init();
  await new Promise((r) => setTimeout(r, 20));
  const scan = (url) => onMessage({ type: 'SCAN_PAGE_WITH_AI', url, pageFacts: {} });

  assert.equal((await scan('https://example.com/a')).rating, 1);
  assert.equal((await scan('https://example.com/a#section')).rating, 1);
  assert.equal(calls, 1);
  assert.equal((await scan('https://example.com/b?x=1')).rating, 1);
  assert.equal(calls, 1);
  assert.equal(await onMessage({ type: 'WAS_SHOWN', url: 'https://example.com/c' }), false);
  await onMessage({ type: 'MARK_SHOWN', url: 'https://example.com/a' });
  assert.equal(await onMessage({ type: 'WAS_SHOWN', url: 'https://example.com/c' }), true);
  assert.equal(await onMessage({ type: 'WAS_SHOWN', url: 'https://other.example.com/' }), false);
  assert.equal((await scan('https://other.example.com/')).rating, 5);
  await onMessage({ type: 'RESET_VISITS' });
  assert.equal((await scan('https://example.com/a')).rating, 5);
});
