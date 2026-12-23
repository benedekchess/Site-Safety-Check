import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

function loadShared(names) {
  const sandbox = { console, URL, fetch, AbortController, setTimeout, clearTimeout };
  vm.createContext(sandbox);
  for (const name of names) {
    const file = path.join(process.cwd(), 'src', 'shared', name + '.js');
    const code = fs.readFileSync(file, 'utf8');
    vm.runInContext(code, sandbox);
  }
  return sandbox.ScamShield;
}

const NS = loadShared(['constants', 'domain', 'storage', 'messages', 'i18n-text', 'ai']);
const { ai, constants } = NS;

test('ai.buildScanPrompt includes page data', (t) => {
  const prompt = ai.buildScanPrompt({
    url: 'https://example.com/page',
    domain: 'example.com',
    https: true,
    title: 'Example Page',
    text: 'Welcome to our store.',
    links: [{ text: 'Contact', url: 'https://example.com/contact' }],
  });
  assert.ok(prompt.includes('https://example.com/page'));
  assert.ok(prompt.includes('example.com'));
  assert.ok(prompt.includes('Welcome to our store.'));
  assert.ok(prompt.includes('Contact -> https://example.com/contact'));
});

test('ai.parseAIResponse extracts verdict and reasons', (t) => {
  const parsed = ai.parseAIResponse('{"verdict":"suspicious","confidence":85,"reasons":["typosquat domain","urgent language"],"summary":"Looks like a scam."}');
  assert.strictEqual(parsed.verdict, 'suspicious');
  assert.strictEqual(parsed.confidence, 85);
  assert.strictEqual(parsed.reasons.length, 2);
  assert.strictEqual(parsed.reasons[0], 'typosquat domain');
  assert.strictEqual(parsed.reasons[1], 'urgent language');
  assert.strictEqual(parsed.summary, 'Looks like a scam.');
});

test('ai.parseAIResponse handles non-JSON gracefully', (t) => {
  const parsed = ai.parseAIResponse('no json here');
  assert.strictEqual(parsed.verdict, 'unknown');
  assert.ok(parsed.reasons.length > 0);
});

test('ai.verdictToRating maps verdicts', (t) => {
  assert.strictEqual(ai.verdictToRating('dangerous', 0), 5);
  assert.strictEqual(ai.verdictToRating('suspicious', 90), 4);
  assert.strictEqual(ai.verdictToRating('suspicious', 50), 3);
  assert.strictEqual(ai.verdictToRating('safe', 90), 1);
  assert.strictEqual(ai.verdictToRating('safe', 30), 2);
  assert.strictEqual(ai.verdictToRating('unknown', 0), 2);
});

test('ai.verdictToLabel returns label', (t) => {
  assert.strictEqual(ai.verdictToLabel(5), 'Very suspicious, known dangerous');
  assert.strictEqual(ai.verdictToLabel(1), 'Safe');
});

test('ai.callAIApi throws on unknown provider', (t) => {
  assert.throws(() => ai.callAIApi('key', 'nope', 'model', 'prompt'), /Unknown provider/);
});

test('domain.isScannableUrl accepts http and https only', (t) => {
  const { domain } = NS;
  assert.strictEqual(domain.isScannableUrl('https://example.com/'), true);
  assert.strictEqual(domain.isScannableUrl('http://example.com/'), true);
  assert.strictEqual(domain.isScannableUrl('chrome://settings'), false);
  assert.strictEqual(domain.isScannableUrl('about:blank'), false);
});

test('domain.getRegistrableDomain extracts eTLD+1', (t) => {
  const { domain } = NS;
  assert.strictEqual(domain.getRegistrableDomain('https://www.example.com/path'), 'example.com');
  assert.strictEqual(domain.getRegistrableDomain('http://localhost:3000/'), 'localhost');
});

test('storage functions fail open without browser', async (t) => {
  const { storage } = NS;
  assert.strictEqual(await storage.getVisitCount('example.com'), 0);
  assert.strictEqual(await storage.isSkipped('example.com'), false);
  assert.strictEqual(await storage.getApiKey(), null);
  assert.strictEqual(await storage.getApiProvider(), null);
  assert.strictEqual(await storage.getAiScanEnabled(), false);
  const res = await storage.setApiKey('test-key-123');
  assert.strictEqual(res.ok, true);
  const provRes = await storage.setApiProvider('groq');
  assert.strictEqual(provRes.ok, true);
  const modelRes = await storage.setAiModel('llama-3.3-70b-versatile');
  assert.strictEqual(modelRes.ok, true);
  const enabledRes = await storage.setAiScanEnabled(true);
  assert.strictEqual(enabledRes.ok, true);
  const listRes = await storage.listSkipDomains();
  assert.strictEqual(listRes.domains.length, 0);
  const skipRes = await storage.addSkip('x.com');
  assert.strictEqual(skipRes.ok, true);
  const resetRes = await storage.resetVisits();
  assert.strictEqual(resetRes.ok, true);
});

test('provider config: Groq/OpenAI use Bearer auth, Google uses x-goog-api-key', (t) => {
  const { PROVIDERS } = constants;
  assert.strictEqual(PROVIDERS.groq.headers('gk').Authorization, 'Bearer gk');
  assert.strictEqual(PROVIDERS.openai.headers('ok').Authorization, 'Bearer ok');
  assert.strictEqual(PROVIDERS.google.headers('gk')['x-goog-api-key'], 'gk');
  assert.strictEqual(PROVIDERS.google.headers('gk').Authorization, undefined);
});

test('provider config: Google endpoint is model-aware and body keeps the system instruction', (t) => {
  const { PROVIDERS } = constants;
  assert.strictEqual(
    PROVIDERS.google.endpoint('gemini-1.5-flash'),
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent',
  );
  const messages = [
    { role: 'system', content: 'SYS' },
    { role: 'user', content: 'USER' },
  ];
  const body = PROVIDERS.google.body('gk', 'gemini-1.5-flash', messages);
  assert.strictEqual(body.systemInstruction.parts[0].text, 'SYS');
  assert.strictEqual(body.contents[0].parts[0].text, 'USER');
  assert.strictEqual(body.model, undefined);
});

test('provider config: Groq/OpenAI chat bodies pass messages through and include the model', (t) => {
  const { PROVIDERS } = constants;
  const messages = [{ role: 'system', content: 'SYS' }, { role: 'user', content: 'USER' }];
  const g = PROVIDERS.groq.body('gk', 'llama-3.3-70b-versatile', messages);
  assert.strictEqual(g.model, 'llama-3.3-70b-versatile');
  assert.deepStrictEqual(g.messages, messages);
  const o = PROVIDERS.openai.body('ok', 'gpt-4o-mini', messages);
  assert.strictEqual(o.model, 'gpt-4o-mini');
  assert.deepStrictEqual(o.messages, messages);
});

function loadWithFetch(fetchImpl) {
  const sandbox = { console, URL, AbortController, setTimeout, clearTimeout, fetch: fetchImpl };
  vm.createContext(sandbox);
  for (const name of ['constants', 'ai']) {
    const file = path.join(process.cwd(), 'src', 'shared', name + '.js');
    vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox);
  }
  return sandbox.ScamShield;
}

test('ai.callAIApi surfaces provider error status and message', async () => {
  const NS = loadWithFetch(async () => ({
    ok: false,
    status: 401,
    text: () => Promise.resolve(JSON.stringify({ error: { message: 'Invalid API key' } })),
  }));
  await assert.rejects(
    () => NS.ai.callAIApi('bad-key', 'groq', 'm', 'p'),
    /AI scan failed: AI API error: 401 .* Invalid API key/,
  );
});

test('ai.callAIApi wraps network failures (e.g. missing host permission / CORS)', async () => {
  const NS = loadWithFetch(async () => { throw new TypeError('Failed to fetch'); });
  await assert.rejects(
    () => NS.ai.callAIApi('k', 'groq', 'm', 'p'),
    /AI scan failed: Failed to fetch/,
  );
});

test('groq default model is a currently valid (non-deprecated) model', (t) => {
  assert.strictEqual(constants.PROVIDERS.groq.defaultModel, 'openai/gpt-oss-20b');
});

test('callAIApiWithModelFallback retries with the default on model-not-found', async () => {
  const calls = [];
  let fallbackArg = null;
  const NS = loadWithFetch(async (url, opts) => {
    const body = JSON.parse(opts.body);
    calls.push(body.model);
    if (body.model === 'deprecated-model') {
      return {
        ok: false,
        status: 404,
        text: () => Promise.resolve(JSON.stringify({ error: { message: 'The model `deprecated-model` does not exist' } })),
      };
    }
    return {
      ok: true,
      status: 200,
      json: () => Promise.resolve({ choices: [{ message: { content: '{"verdict":"safe","confidence":90,"reasons":[],"summary":"ok"}' } }] }),
    };
  });
  const res = await NS.ai.callAIApiWithModelFallback('k', 'groq', 'deprecated-model', 'p', (dm) => { fallbackArg = dm; });
  assert.strictEqual(res.verdict, 'safe');
  assert.deepStrictEqual(calls, ['deprecated-model', 'openai/gpt-oss-20b']);
  assert.strictEqual(fallbackArg, 'openai/gpt-oss-20b');
});

test('callAIApiWithModelFallback does not retry on non-model errors', async () => {
  const calls = [];
  const NS = loadWithFetch(async (url, opts) => {
    calls.push(JSON.parse(opts.body).model);
    return { ok: false, status: 401, text: () => Promise.resolve(JSON.stringify({ error: { message: 'Invalid API key' } })) };
  });
  await assert.rejects(
    () => NS.ai.callAIApiWithModelFallback('k', 'groq', 'some-model', 'p', null),
    /401/,
  );
  assert.deepStrictEqual(calls, ['some-model']);
});
