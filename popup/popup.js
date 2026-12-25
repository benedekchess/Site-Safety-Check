globalThis.ScamShield = globalThis.ScamShield || {};
(function (NS) {
  'use strict';
  const API_KEY_STORAGE_KEY = 'apiKey';
  const API_PROVIDER_STORAGE_KEY = 'apiProvider';
  const AI_MODEL_STORAGE_KEY = 'aiModel';
  const AI_SCAN_ENABLED_STORAGE_KEY = 'aiScanEnabled';
  const REQUEST_TIMEOUT_MS = 30000;
  const MAX_PROMPT_LENGTH = 8000;
  const MAX_VISITS_BEFORE_TRUST = 5;

  const PROVIDERS = {
    groq: {
      name: 'Groq',
      endpoint: 'https://api.groq.com/openai/v1/chat/completions',
      defaultModel: 'openai/gpt-oss-20b',
      headers: (key) => ({ 'Authorization': 'Bearer ' + key }),
      body: (key, model, messages) => ({
        model: model,
        messages: messages,
        temperature: 0.2,
        max_tokens: 1000,
      }),
      extractText: (json) => {
        try { return json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content || ''; } catch { return ''; }
      },
    },
    google: {
      name: 'Google',
      // Gemini generateContent authenticates an API key with x-goog-api-key (not Bearer),
      // and the model lives in the path, so build the endpoint per model.
      endpoint: (model) => 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent',
      defaultModel: 'gemini-1.5-flash',
      headers: (key) => ({ 'x-goog-api-key': key }),
      body: (key, model, messages) => {
        const sys = messages.find((m) => m.role === 'system');
        const userText = messages.filter((m) => m.role === 'user').map((m) => m.content).join('\n');
        return {
          systemInstruction: sys ? { parts: [{ text: sys.content }] } : undefined,
          contents: [{ parts: [{ text: userText }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 1000 },
        };
      },
      extractText: (json) => {
        try { return json.candidates && json.candidates[0] && json.candidates[0].content && json.candidates[0].content.parts && json.candidates[0].content.parts[0] && json.candidates[0].content.parts[0].text || ''; } catch { return ''; }
      },
    },
  };

  const AI_SYSTEM_PROMPT = `You are a website safety analyst. Analyze the website below and determine if it is safe, suspicious, or dangerous for a visitor.

Consider:
- Domain name: does it resemble a well-known brand (typosquat), look random/numeric, or use suspicious words?
- HTTPS: is the connection secure?
- Page content: pressure language, urgent account warnings, fake discounts, countdown timers, suspicious redirects, missing policies/contact info
- Business model: too-good-to-be-true deals, requests for payment/login before delivering value
- Overall trustworthiness

Respond ONLY with a JSON object like:
{"verdict":"safe|suspicious|dangerous","confidence":0-100,"reasons":["short reason 1","short reason 2"],"summary":"one sentence summary"}

Be concise. Do not explain outside the JSON.`;


  const RATING_LABELS = {
    1: 'Safe',
    2: 'Slightly suspicious',
    3: 'Suspicious',
    4: 'Very suspicious',
    5: 'Very suspicious, known dangerous',
  };

  NS.constants = {
    API_KEY_STORAGE_KEY, API_PROVIDER_STORAGE_KEY, AI_MODEL_STORAGE_KEY, AI_SCAN_ENABLED_STORAGE_KEY,
    REQUEST_TIMEOUT_MS, MAX_PROMPT_LENGTH, MAX_VISITS_BEFORE_TRUST,
    PROVIDERS, AI_SYSTEM_PROMPT, RATING_LABELS,
  };
})(globalThis.ScamShield = globalThis.ScamShield || {});

globalThis.ScamShield = globalThis.ScamShield || {};
(function (NS) {
  'use strict';
  const MULTI_PART_SUFFIXES = new Set([
    'co.uk','org.uk','ac.uk','gov.uk','me.uk','ltd.uk','plc.uk','net.uk',
    'com.au','net.au','org.au','edu.au','gov.au','id.au','csiro.au',
    'co.nz','net.nz','org.nz','govt.nz','school.nz',
    'com.br','com.cn','com.tw','co.jp','ne.jp','or.jp','ac.jp','go.jp',
    'co.in','net.in','org.in','co.kr','re.kr','or.kr','pe.kr',
    'com.sg','com.my','com.ph','com.vn','com.hk','com.tr','com.mx',
    'com.ar','com.co','com.pe','com.ve','com.ua','com.pl','com.za','org.za',
    'com.eg','com.sa','com.qa','co.il','org.il','ac.il','gov.il',
    'com.et','com.pk','com.bd','com.lk','com.np','com.mm','com.kh','com.la',
  ]);
  function isHttpUrl(value) {
    try { const u = new URL(value); return u.protocol === 'http:' || u.protocol === 'https:'; } catch { return false; }
  }
  function isScannableUrl(value) {
    if (!isHttpUrl(value)) return false;
    try { const u = new URL(value); return !!u.hostname && u.hostname.length > 0; } catch { return false; }
  }
  function isIpHost(host) {
    return /^(?:(?:\d{1,3}\.){3}\d{1,3}|\[[0-9a-fA-F:]+\])$/.test(host);
  }
  function normalizeHost(hostname) { return String(hostname || '').toLowerCase().replace(/\.$/, ''); }
  function normalizeDomain(value) { return normalizeHost(value); }
  function getRegistrableDomain(value) {
    let host;
    try { host = new URL(value).hostname; } catch { host = String(value || ''); }
    host = normalizeHost(host);
    if (!host) return '';
    if (host === 'localhost' || host.startsWith('127.') || host === '0.0.0.0' || isIpHost(host)) return host;
    const labels = host.split('.');
    if (labels.length <= 2) return host;
    const two = labels.slice(-2).join('.');
    if (MULTI_PART_SUFFIXES.has(two)) return labels.length >= 3 ? labels.slice(-3).join('.') : host;
    return labels.slice(-2).join('.');
  }
  function firstLabel(host) { const reg = getRegistrableDomain(host); return reg ? reg.split('.')[0] : ''; }
  function looksRandomOrHyphenated(host) {
    host = normalizeHost(host);
    if (!host) return false;
    const labels = host.split('.');
    const sld = labels.length >= 2 ? labels[labels.length - 2] : labels[0];
    if (!sld) return false;
    if (/^\d+$/.test(sld)) return true;
    if (sld.length <= 2) return false;
    if (/[a-z]/i.test(sld) && /\d/.test(sld) && sld.length >= 6) return true;
    if (/^[a-f0-9]{10,}$/.test(sld)) return true;
    if (/-/.test(sld) && (/\d/.test(sld) || sld.length > 15)) return true;
    if (sld.length >= 12 && !/[aeiou]{2,}/i.test(sld)) return true;
    return false;
  }
  NS.domain = { isHttpUrl, isScannableUrl, normalizeHost, normalizeDomain, getRegistrableDomain, firstLabel, looksRandomOrHyphenated, MULTI_PART_SUFFIXES };
})(globalThis.ScamShield = globalThis.ScamShield || {});

globalThis.ScamShield = globalThis.ScamShield || {};
(function (NS) {
  'use strict';
  const KEYS = {
    visitCounts: 'visitCounts',
    skipDomains: 'skipDomains',
    settings: 'settings',
    rdapCache: 'rdapCache',
    lastResult: 'lastResult',
    apiKey: 'apiKey',
    apiProvider: 'apiProvider',
    aiModel: 'aiModel',
    aiScanEnabled: 'aiScanEnabled',
  };
  function browserStorage() {
    return (globalThis.browser && globalThis.browser.storage && globalThis.browser.storage.local) || null;
  }
  async function localGet(key) {
    const store = browserStorage();
    if (!store) return {};
    try { return await store.get(key); } catch { return {}; }
  }
  async function localSet(key, value) {
    const store = browserStorage();
    if (!store) return;
    try { await store.set({ [key]: value }); } catch { /* fail open */ }
  }
  async function getSettings() {
    const data = await localGet(KEYS.settings);
    const s = data[KEYS.settings];
    return { domainAgeEnabled: s && s.domainAgeEnabled === true };
  }
  async function setSettings(patch) {
    const current = await getSettings();
    await localSet(KEYS.settings, Object.assign({}, current, patch));
    return Object.assign({}, current, patch);
  }
  async function getVisitCounts() {
    const data = await localGet(KEYS.visitCounts);
    return data[KEYS.visitCounts] || {};
  }
  async function incrementVisit(domain) {
    const counts = await getVisitCounts();
    const next = Object.assign({}, counts);
    next[domain] = (next[domain] || 0) + 1;
    await localSet(KEYS.visitCounts, next);
    return next[domain];
  }
  async function getVisitCount(domain) {
    const counts = await getVisitCounts();
    return counts[domain] || 0;
  }
  async function getSkipDomains() {
    const data = await localGet(KEYS.skipDomains);
    return data[KEYS.skipDomains] || {};
  }
  async function isSkipped(domain) {
    const map = await getSkipDomains();
    return Boolean(map[domain]);
  }
  async function addSkip(domain) {
    const map = await getSkipDomains();
    const next = Object.assign({}, map);
    next[domain] = true;
    await localSet(KEYS.skipDomains, next);
    return { ok: true };
  }
  async function removeSkip(domain) {
    const map = await getSkipDomains();
    const next = Object.assign({}, map);
    delete next[domain];
    await localSet(KEYS.skipDomains, next);
    return { ok: true };
  }
  async function listSkipDomains() {
    const map = await getSkipDomains();
    return { domains: Object.keys(map) };
  }
  async function resetVisits() {
    await localSet(KEYS.visitCounts, {});
    return { ok: true };
  }
  async function getLastResult() {
    const data = await localGet(KEYS.lastResult);
    return data[KEYS.lastResult] || null;
  }
  async function setLastResult(result) {
    await localSet(KEYS.lastResult, result);
    return { ok: true };
  }
  async function getRdapCache() {
    const data = await localGet(KEYS.rdapCache);
    return data[KEYS.rdapCache] || {};
  }
  async function setRdapCacheEntry(domain, entry) {
    const cache = await getRdapCache();
    const next = Object.assign({}, cache);
    next[domain] = entry;
    await localSet(KEYS.rdapCache, next);
    return { ok: true };
  }
  async function getApiKey() {
    const data = await localGet(KEYS.apiKey);
    return data[KEYS.apiKey] || null;
  }
  async function setApiKey(key) {
    await localSet(KEYS.apiKey, key || null);
    return { ok: true };
  }
  async function getApiProvider() {
    const data = await localGet(KEYS.apiProvider);
    return data[KEYS.apiProvider] || null;
  }
  async function setApiProvider(provider) {
    await localSet(KEYS.apiProvider, provider || null);
    return { ok: true };
  }
  async function getAiModel() {
    const data = await localGet(KEYS.aiModel);
    return data[KEYS.aiModel] || null;
  }
  async function setAiModel(model) {
    await localSet(KEYS.aiModel, model || null);
    return { ok: true };
  }
  async function getAiScanEnabled() {
    const data = await localGet(KEYS.aiScanEnabled);
    const v = data[KEYS.aiScanEnabled];
    return v !== undefined ? Boolean(v) : false;
  }
  async function setAiScanEnabled(enabled) {
    await localSet(KEYS.aiScanEnabled, Boolean(enabled));
    return { ok: true };
  }
  async function getAiSettings() {
    const [key, provider, model, enabled] = await Promise.all([
      getApiKey(), getApiProvider(), getAiModel(), getAiScanEnabled(),
    ]);
    return { apiKey: key, apiProvider: provider, aiModel: model, aiScanEnabled: enabled };
  }
  NS.storage = {
    KEYS, localGet, localSet, getSettings, setSettings, getVisitCounts, incrementVisit,
    getVisitCount, getSkipDomains, isSkipped, addSkip, removeSkip, listSkipDomains,
    resetVisits, getLastResult, setLastResult, getRdapCache, setRdapCacheEntry,
    getApiKey, setApiKey, getApiProvider, setApiProvider, getAiModel, setAiModel,
    getAiScanEnabled, setAiScanEnabled, getAiSettings,
  };
})(globalThis.ScamShield = globalThis.ScamShield || {});

globalThis.ScamShield = globalThis.ScamShield || {};
(function (NS) {
  'use strict';
  NS.messages = {
    GET_SITE_STATE: 'GET_SITE_STATE',
    SCAN_PAGE: 'SCAN_PAGE',
    SCAN_PAGE_WITH_AI: 'SCAN_PAGE_WITH_AI',
    GET_LAST_RESULT: 'GET_LAST_RESULT',
    SET_DOMAIN_AGE_ENABLED: 'SET_DOMAIN_AGE_ENABLED',
    RESET_VISITS: 'RESET_VISITS',
    SKIP_DOMAIN: 'SKIP_DOMAIN',
    UNSKIP_DOMAIN: 'UNSKIP_DOMAIN',
    LIST_SKIP_DOMAINS: 'LIST_SKIP_DOMAINS',
    SET_API_KEY: 'SET_API_KEY',
    SET_API_PROVIDER: 'SET_API_PROVIDER',
    SET_AI_MODEL: 'SET_AI_MODEL',
    SET_AI_SCAN_ENABLED: 'SET_AI_SCAN_ENABLED',
    GET_API_KEY: 'GET_API_KEY',
    GET_AI_SETTINGS: 'GET_AI_SETTINGS',
    OPEN_SETUP: 'OPEN_SETUP',
    TEST_API_KEY: 'TEST_API_KEY',
  };
})(globalThis.ScamShield = globalThis.ScamShield || {});

globalThis.ScamShield = globalThis.ScamShield || {};
(function (NS) {
  'use strict';
  NS.i18n = {
    shieldChecking: 'Checking site safety\u2026',
    scanningAi: 'Scanning with AI\u2026',
    modalTitle: 'Suspicious website',
    continueButton: 'Continue to site',
    skipButton: "Don't show again for this site",
    searchReviewsButton: 'Search Google reviews',
    noResult: 'No scan result for this site yet.',
    popupTitle: 'Site Safety Check',
    domainAgeToggle: 'Check domain age',
    domainAgeToggleDesc: "Sends the domain name to the registry RDAP server to check its age.",
    resetVisitsButton: 'Reset visit counts',
    skippedHeading: 'Skipped domains',
    removeSkip: 'Remove',
    trustHigh: 'High',
    trustMedium: 'Medium',
    trustLow: 'Low',
    trustUnknown: 'Unknown',
    reviewSummary: 'Checked {oneStar} one-star and {twoStar} two-star reviews.',
    reviewNoReviews: 'No product reviews were found on this page.',
    reviewWarning: 'A high share of reviews report non-delivery or items not as described.',
    settingsPrivacy: 'Privacy: data is stored locally in your browser. No analytics or telemetry.',
    apiKeyMissingTitle: 'AI safety scanning not configured',
    apiKeyMissingBody: 'Site Safety Check uses an AI provider to scan websites. Enter an API key to enable scanning.',
    apiKeyLabel: 'API key:',
    providerLabel: 'AI provider:',
    providerGroq: 'Groq',
    providerGoogle: 'Google',
    modelLabel: 'Model:',
    saveApiKey: 'Save',
    testApiKey: 'Test key',
    removeApiKey: 'Remove API key',
    apiKeySaved: 'API key saved.',
    apiKeyTestOk: 'API key works.',
    apiKeyTestFail: 'API key test failed.',
    aiScanEnabledLabel: 'Enable AI scanning',
    aiScanEnabledDesc: 'Send page content to your AI provider for safety analysis.',
    aiResultSafe: 'AI considers this site safe.',
    aiResultUnsafe: 'AI flagged this site as suspicious.',
    aiError: 'AI scan failed.',
    safeTitle: 'Site Safety Check',
    safeBody: 'AI considers this site safe.',
    safeButton: 'OK',
  };
  function format(template, values) {
    return String(template).replace(/\{([^}]+)\}/g, (_, k) => values[k] !== undefined ? String(values[k]) : '{' + k + '}');
  }
  NS.i18n.format = format;
})(globalThis.ScamShield = globalThis.ScamShield || {});

globalThis.ScamShield = globalThis.ScamShield || {};
(function (NS) {
  'use strict';
  const C = NS.constants || {};
  const PROVIDERS = C.PROVIDERS || {};
  const REQUEST_TIMEOUT_MS = C.REQUEST_TIMEOUT_MS || 30000;
  const MAX_PROMPT_LENGTH = C.MAX_PROMPT_LENGTH || 8000;

  function truncate(s, n) {
    s = String(s || '');
    if (s.length <= n) return s;
    return s.slice(0, n) + '...';
  }

  function buildScanPrompt(pageData) {
    const lines = [];
    lines.push('URL: ' + pageData.url);
    lines.push('Domain: ' + pageData.domain);
    lines.push('HTTPS: ' + (pageData.https ? 'yes' : 'no'));
    if (pageData.title) lines.push('Title: ' + truncate(pageData.title, 200));
    if (pageData.text) lines.push('Visible text: ' + truncate(pageData.text, 3000));
    if (pageData.links && pageData.links.length) {
      lines.push('Links (sample): ' + pageData.links.slice(0, 10).map(function (l) { return l.text + ' -> ' + l.url; }).join('; '));
    }
    lines.push('');
    lines.push(C.AI_SYSTEM_PROMPT || 'Analyze this website for safety.');
    return lines.join('\n');
  }

  function callAIApi(apiKey, providerId, model, prompt) {
    const prov = PROVIDERS[providerId];
    if (!prov) throw new Error('Unknown provider: ' + providerId);
    const endpoint = typeof prov.endpoint === 'function' ? prov.endpoint(model) : prov.endpoint;
    const headers = Object.assign(
      { 'Content-Type': 'application/json' },
      prov.headers ? prov.headers(apiKey) : { Authorization: 'Bearer ' + apiKey },
    );
    const messages = [
      { role: 'system', content: C.AI_SYSTEM_PROMPT || 'You are a website safety analyst.' },
      { role: 'user', content: prompt },
    ];
    const body = prov.body(apiKey, model, messages);
    const controller = new AbortController();
    const timeout = setTimeout(function () { controller.abort(); }, REQUEST_TIMEOUT_MS);
    return fetch(endpoint, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    }).then(function (res) {
      clearTimeout(timeout);
      if (!res.ok) {
        return res.text().then(function (txt) {
          var detail = '';
          try {
            var j = JSON.parse(txt);
            detail = (j.error && (j.error.message || j.error)) || j.message || '';
          } catch (e) { detail = String(txt || '').slice(0, 200); }
          throw new Error('AI API error: ' + res.status + (detail ? ' — ' + detail : ''));
        });
      }
      return res.json();
    }).then(function (json) {
      const text = prov.extractText(json);
      return parseAIResponse(text);
    }).catch(function (err) {
      throw new Error('AI scan failed: ' + err.message);
    });
  }

  function isModelNotFoundError(msg) {
    return /404/.test(msg) && /does not exist|not found|no such model|unknown model/i.test(msg);
  }

  // Retry once with the provider default when the requested model doesn't exist
  // (e.g. a deprecated model ID still saved in storage). onFallback(defaultModel)
  // lets the caller persist the corrected model.
  async function callAIApiWithModelFallback(apiKey, providerId, model, prompt, onFallback) {
    const prov = PROVIDERS[providerId];
    if (!prov) throw new Error('Unknown provider: ' + providerId);
    const defaultModel = prov.defaultModel;
    try {
      return await callAIApi(apiKey, providerId, model, prompt);
    } catch (e) {
      if (defaultModel && model !== defaultModel && isModelNotFoundError(e.message)) {
        if (onFallback) onFallback(defaultModel);
        return callAIApi(apiKey, providerId, defaultModel, prompt);
      }
      throw e;
    }
  }

  function parseAIResponse(text) {
    try {
      const start = text.indexOf('{');
      const end = text.lastIndexOf('}');
      if (start < 0 || end < start) throw new Error('no JSON');
      const obj = JSON.parse(text.slice(start, end + 1));
      const verdict = String(obj.verdict || 'safe').toLowerCase();
      const confidence = Number(obj.confidence) || 0;
      const reasons = Array.isArray(obj.reasons) ? obj.reasons : [];
      const summary = String(obj.summary || '');
      return { verdict, confidence, reasons, summary, raw: text };
    } catch (e) {
      return { verdict: 'unknown', confidence: 0, reasons: ['Could not parse AI response'], summary: '', raw: text };
    }
  }

  function verdictToRating(verdict, confidence) {
    switch (verdict) {
      case 'dangerous': return 5;
      case 'suspicious': return confidence >= 70 ? 4 : 3;
      case 'safe': return confidence >= 70 ? 1 : 2;
      default: return 2;
    }
  }

  function verdictToLabel(rating) {
    const L = (C.RATING_LABELS || {});
    return L[rating] || L[2] || 'Suspicious';
  }

  NS.ai = {
    buildScanPrompt, callAIApi, callAIApiWithModelFallback, isModelNotFoundError, parseAIResponse, verdictToRating, verdictToLabel,
  };
})(globalThis.ScamShield = globalThis.ScamShield || {});

(function () {
  'use strict';
  var browser = globalThis.browser;
  var root = document.getElementById('ss-root');
  var MASK = '••••••••';

  function escapeText(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function badgeClass(rating) { return 'r' + Math.min(5, Math.max(1, rating || 1)); }
  function send(type, payload) {
    return browser.runtime.sendMessage(Object.assign({ type: type }, payload || {}));
  }
  function status(msg) {
    var el = document.getElementById('ss-status');
    if (!el) { el = document.createElement('div'); el.id = 'ss-status'; root.appendChild(el); }
    el.textContent = msg;
    setTimeout(function () { el.textContent = ''; }, 3000);
  }

  function providerOptions(selected) {
    var opts = [
      { value: 'groq', label: 'Groq' },
      { value: 'google', label: 'Google' },
    ];
    return opts.map(function (o) {
      return '<option value="' + o.value + '" ' + (o.value === selected ? 'selected' : '') + '>' + o.label + '</option>';
    }).join('');
  }

  async function loadSettings() {
    var d = await browser.storage.local.get('settings');
    return (d && d.settings) || {};
  }
  async function loadAiSettings() {
    return await browser.runtime.sendMessage({ type: 'GET_AI_SETTINGS' }) || {};
  }
  async function loadSkipDomains() {
    var d = await browser.storage.local.get('skipDomains');
    return (d && d.skipDomains) || {};
  }
  async function loadLastResult() {
    var d = await browser.storage.local.get('lastResult');
    return (d && d.lastResult) || null;
  }

  function renderApiKeySection(ai) {
    var key = ai.apiKey || '';
    var hasKey = Boolean(key);
    var provider = (ai.apiProvider === 'google') ? 'google' : 'groq';
    var model = ai.aiModel || '';
    var enabled = ai.aiScanEnabled !== false;
    var parts = [];
    parts.push('<div class="section"><h3 style="margin:0 0 6px;font-size:14px">AI API Key</h3>');
    // Always render an editable key field. When a key is stored it is prefilled with the
    // mask (not readonly) so the user can replace it; "Test key" falls back to the stored
    // key when the field still shows the mask, so a saved key can be validated without
    // re-typing it.
    parts.push('<label style="display:block;font-size:12px;margin-bottom:2px">API key</label>');
    parts.push('<input type="password" id="ss-api-key" placeholder="Paste your API key" style="width:100%;padding:6px;font-size:12px;border:1px solid #ccc;border-radius:4px;" value="' + (hasKey ? MASK : '') + '">');
    parts.push('<div id="ss-key-hint" style="font-size:11px;color:#666;margin-top:4px">' + (hasKey ? 'Key is set. Type a new key to replace it, or leave as is to keep it.' : 'Paste a key from Groq or Google.') + '</div>');
    parts.push('<label style="display:block;font-size:12px;margin-top:8px;margin-bottom:2px">Provider</label>');
    parts.push('<select id="ss-provider" style="width:100%;padding:6px;font-size:12px;border:1px solid #ccc;border-radius:4px;">' + providerOptions(provider) + '</select>');
    parts.push('<label style="display:block;font-size:12px;margin-top:8px;margin-bottom:2px">Model</label>');
    parts.push('<input type="text" id="ss-model" placeholder="default model" style="width:100%;padding:6px;font-size:12px;border:1px solid #ccc;border-radius:4px;" value="' + escapeText(model) + '">');
    parts.push('<label style="display:block;font-size:12px;margin-top:8px;margin-bottom:2px"><input type="checkbox" id="ss-ai-enabled" ' + (enabled ? 'checked' : '') + '> Enable AI scanning</label>');
    parts.push('<div style="font-size:11px;color:#666;margin-top:2px">Send page content to your AI provider for safety analysis.</div>');
    parts.push('<div id="ss-key-status" style="font-size:11px;margin-top:6px"></div>');
    parts.push('<div style="margin-top:8px"><button id="ss-set-key" class="primary">Save API key</button> <button id="ss-test-key">Test key</button> <button id="ss-remove-key" class="danger">Remove key</button></div>');
    parts.push('<div style="margin-top:8px"><button id="ss-open-setup">Open setup window</button></div>');
    parts.push('</div>');
    return parts.join('');
  }

  function renderDomainAge(settings) {
    var checked = Boolean(settings.domainAgeEnabled);
    return '<div class="section"><label style="display:flex;align-items:center;gap:8px;"><input type="checkbox" id="ss-domain-age" ' + (checked ? 'checked' : '') + '> Check domain age</label><div class="desc">Sends the domain name to the registry RDAP server to check its age.</div></div>';
  }

  async function render() {
    var settings = await loadSettings();
    var ai = await loadAiSettings();
    var skips = await loadSkipDomains();
    var result = await loadLastResult();
    var parts = [];
    root.style.backgroundColor = '';
    root.style.color = '';
    document.body.style.backgroundColor = '';
    document.body.style.color = '';
    parts.push('<h2>Site Safety Check</h2>');
    parts.push(renderApiKeySection(ai));
    if (result) {
      var rating = result.rating || 1;
      var unsafe = rating >= 3;
      if (unsafe) {
        root.style.backgroundColor = '#b00020';
        root.style.color = '#fff';
        document.body.style.backgroundColor = '#b00020';
        document.body.style.color = '#fff';
      } else {
        root.style.backgroundColor = '#2e7d32';
        root.style.color = '#fff';
        document.body.style.backgroundColor = '#2e7d32';
        document.body.style.color = '#fff';
      }
      parts.push('<div class="section"><div style="font-size:13px">Latest scan for <strong>' + escapeText(result.domain) + '</strong></div><span class="badge ' + badgeClass(rating) + '">' + escapeText(result.label) + ' (' + rating + '/5)</span>');
      if (unsafe) parts.push('<div style="margin-top:6px;font-size:13px;font-weight:600">' + escapeText('This site is not safe. Proceed with caution!') + '</div>');
      if (result.aiResult && result.aiResult.summary) parts.push('<div style="margin-top:4px;font-size:12px">' + escapeText(result.aiResult.summary) + '</div>');
      if (result.reasons && result.reasons.length) parts.push('<ul style="margin:6px 0 0;padding-left:16px;font-size:12px;text-align:left">' + result.reasons.map(function (r) { return '<li>' + escapeText(r) + '</li>'; }).join('') + '</ul>');
      parts.push('<div style="font-size:11px;color:#666;margin-top:6px">Scanned ' + escapeText(result.scannedAt || '') + '</div>');
      parts.push('</div>');
    } else {
      parts.push('<div class="section"><span class="empty">No scan result for this site yet.</span></div>');
    }
    parts.push(renderDomainAge(settings));
    parts.push('<div class="section"><button id="ss-reset" class="primary">Reset visit counts</button></div>');
    var domains = Object.keys(skips || {});
    if (domains.length) {
      parts.push('<div class="section"><div style="font-size:13px;margin-bottom:4px">Skipped domains</div><div class="skip-list">' + domains.map(function (d) {
        return '<div class="skip-row"><span>' + escapeText(d) + '</span><button class="skip-remove" data-d="' + escapeText(d) + '">Remove</button></div>';
      }).join('') + '</div></div>');
    }
    root.innerHTML = parts.join('');

    var setKeyBtn = document.getElementById('ss-set-key');
    var keyInput = document.getElementById('ss-api-key');
    var providerSelect = document.getElementById('ss-provider');
    var modelInput = document.getElementById('ss-model');
    var enabledToggle = document.getElementById('ss-ai-enabled');
    var keyStatus = document.getElementById('ss-key-status');
    var testKeyBtn = document.getElementById('ss-test-key');
    var removeKeyBtn = document.getElementById('ss-remove-key');

    // The effective key to act on: a key the user typed (anything other than the mask),
    // else the already-stored key, else null. This lets "Test key" validate a saved key
    // and "Save API key" keep/update it without requiring the user to re-type the mask.
    function effectiveKey() {
      var raw = keyInput.value.trim();
      if (raw && raw !== MASK) return raw;
      if (ai.apiKey) return ai.apiKey;
      return null;
    }
    function setKeyStatus(msg, ok) {
      keyStatus.textContent = msg;
      keyStatus.style.color = ok ? '#2e7d32' : '#b00020';
    }

    if (keyInput) keyInput.addEventListener('focus', function () {
      if (keyInput.value === MASK) keyInput.select();
    });

    if (setKeyBtn) setKeyBtn.addEventListener('click', function () {
      var k = effectiveKey();
      if (!k) { setKeyStatus('Enter a key first.', false); return; }
      send('SET_API_KEY', { key: k }).then(function () {
        return send('SET_API_PROVIDER', { provider: providerSelect.value });
      }).then(function () {
        return send('SET_AI_MODEL', { model: modelInput.value.trim() || undefined });
      }).then(function () {
        return send('SET_AI_SCAN_ENABLED', { enabled: enabledToggle.checked });
      }).then(function () {
        ai.apiKey = k;
        keyInput.value = MASK;
        setKeyStatus('API key saved.', true);
      }).catch(function (e) {
        setKeyStatus('Save failed: ' + e.message, false);
      });
    });
    if (testKeyBtn) testKeyBtn.addEventListener('click', function () {
      var k = effectiveKey();
      if (!k) { setKeyStatus('Enter a key first.', false); return; }
      keyStatus.textContent = 'Testing…';
      keyStatus.style.color = '#666';
      send('TEST_API_KEY', { key: k, provider: providerSelect.value, model: modelInput.value.trim() || undefined }).then(function (res) {
        if (res.ok) setKeyStatus('API key works.', true);
        else setKeyStatus('Test failed: ' + (res.error || 'unknown'), false);
      }).catch(function (e) {
        setKeyStatus('Test failed: ' + e.message, false);
      });
    });
    if (removeKeyBtn) removeKeyBtn.addEventListener('click', function () {
      send('SET_API_KEY', { key: null }).then(function () {
        ai.apiKey = null;
        keyInput.value = '';
        setKeyStatus('API key removed.', true);
      }).catch(function (e) {
        setKeyStatus('Remove failed: ' + e.message, false);
      });
    });

    var openSetupBtn = document.getElementById('ss-open-setup');
    if (openSetupBtn) openSetupBtn.addEventListener('click', function () {
      send('OPEN_SETUP');
    });

    var toggle = document.getElementById('ss-domain-age');
    if (toggle) toggle.addEventListener('change', function () {
      var enabled = toggle.checked;
      send('SET_DOMAIN_AGE_ENABLED', { enabled: enabled }).then(function () {
        return browser.storage.local.get('settings');
      }).then(function (d) {
        var actual = (d && d.settings && d.settings.domainAgeEnabled) === true;
        toggle.checked = actual;
      }).catch(function () { toggle.checked = false; });
    });
    var resetBtn = document.getElementById('ss-reset');
    if (resetBtn) resetBtn.addEventListener('click', function () {
      send('RESET_VISITS').then(function () { status('Visit counts reset.'); });
    });
    document.querySelectorAll('.skip-remove').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var d = btn.getAttribute('data-d');
        send('UNSKIP_DOMAIN', { domain: d }).then(function () { render(); });
      });
    });
  }

  render();
})();

