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
  var root = document.getElementById('ss-root') || document.body;

  function getResult() {
    var hash = location.hash || '';
    var json = hash.charAt(0) === '#' ? hash.slice(1) : hash;
    if (!json) return null;
    try { return JSON.parse(decodeURIComponent(json)); } catch (e) { return null; }
  }
  function escapeText(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function render(result) {
    var rating = result && result.rating ? result.rating : 1;
    var label = result && result.label ? result.label : 'Suspicious';
    var domain = result && result.domain ? result.domain : '';
    var reasons = (result && result.reasons) || [];
    var review = result && result.reviewSummary;
    var reasonsHtml = reasons.map(function (r) { return '<li>' + escapeText(r) + '</li>'; }).join('');
    var reviewHtml = '';
    var showSearch = false;
    if (review) {
      reviewHtml = '<p>Checked ' + (review.oneStar || 0) + ' one-star and ' + (review.twoStar || 0) + ' two-star reviews.</p><p><strong>Trust:</strong> ' + escapeText(review.trust || 'Unknown') + '</p>';
      if (review.warning) reviewHtml += '<p style="color:#b00000;margin:6px 0">A high share of reviews report non-delivery or items not as described.</p>';
      showSearch = Boolean(review.complaints > 0);
    }
    var buttons = '<button id="ss-continue">Continue to site</button><button id="ss-skip">Don\'t show again for this site</button>';
    if (showSearch) buttons += '<button id="ss-search">Search Google reviews</button>';
    var unsafe = rating >= 3;
    var bgColor = unsafe ? '#b00020' : '#2e7d32';
    var heading = unsafe ? 'This site is not safe. Proceed with caution!' : 'Suspicious website';
    root.innerHTML = '<div style="font-family:sans-serif;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;text-align:center;background:' + bgColor + 'ee;"><div style="max-width:420px;width:100%;padding:20px;border:1px solid #ddd;border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,0.15);background:#fff;color:#1a1a1a;"><h2 style="margin:0 0 12px;font-size:18px;color:' + bgColor + '">' + escapeText(heading) + '</h2><div style="font-size:15px;margin-bottom:8px">Rating <strong>' + rating + '/5</strong> — ' + escapeText(label) + '</div>' + (reasonsHtml ? '<ul style="margin:4px 0;padding-left:18px;text-align:left;">' + reasonsHtml + '</ul>' : '') + reviewHtml + '<div style="margin-top:14px;display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;"><button id="ss-continue" style="border:1px solid #ccc;background:#fff;color:#1a1a1a;padding:8px 14px;border-radius:4px;cursor:pointer;font-size:13px">Continue to site</button><button id="ss-skip" style="border:1px solid #ccc;background:#f5f5f5;color:#1a1a1a;padding:8px 14px;border-radius:4px;cursor:pointer;font-size:13px">Don\'t show again for this site</button>' + (showSearch ? '<button id="ss-search" style="border:1px solid #1a73e8;background:#1a73e8;color:#fff;padding:8px 14px;border-radius:4px;cursor:pointer;font-size:13px">Search Google reviews</button>' : '') + '</div></div></div>';
    var btnContinue = document.getElementById('ss-continue');
    var btnSkip = document.getElementById('ss-skip');
    var btnSearch = document.getElementById('ss-search');
    if (btnContinue) btnContinue.addEventListener('click', function () { try { window.close(); } catch (e) { location.href = 'about:blank'; } });
    if (btnSkip) btnSkip.addEventListener('click', function () {
      try { browser.runtime.sendMessage({ type: 'SKIP_DOMAIN', domain: domain }); } catch (e) {}
      removeView();
    });
    if (btnSearch) btnSearch.addEventListener('click', function () {
      var query = encodeURIComponent('"' + escapeText(domain) + '" reviews');
      try { browser.tabs.create({ url: 'https://www.google.com/search?q=' + query }); } catch (e) {}
    });
  }
  function removeView() { try { root.innerHTML = ''; } catch (e) {} }
  var result = getResult();
  if (result && result.rating >= 2) render(result);
  else removeView();
})();

