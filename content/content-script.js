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
  var NS = globalThis.ScamShield;
  if (!NS) return;
  var browser = globalThis.browser;
  var D = NS.domain;
  var St = NS.storage;
  var M = NS.messages;
  var C = NS.constants;
  var MAX_VISITS = C.MAX_VISITS_BEFORE_TRUST;

  if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
  if (window.top !== window) return;

  var shieldHost = null;
  var modalHost = null;
  var cssPromise = null;

  function fetchCss() {
    if (cssPromise) return cssPromise;
    cssPromise = (function () {
      try {
        return fetch(browser.runtime.getURL('content/warning.css')).then(function (r) { return r.text(); });
      } catch (e) { return Promise.resolve(''); }
    })();
    return cssPromise;
  }

  function removeNode(node) {
    if (node) { try { node.remove(); } catch (e) {} }
  }

  function showShield(css) {
    if (shieldHost) return;
    var host = document.createElement('div');
    host.id = 'scamshield-shield';
    host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;margin:0;padding:0;border:none;';
    var shadow = host.attachShadow({ mode: 'closed' });
    shadow.innerHTML = '<style>' + (css || '') + '</style><div class="ss-shield" role="status" aria-live="polite"><div class="ss-spinner"></div><p>' + NS.i18n.scanningAi + '</p></div>';
    (document.documentElement || document).appendChild(host);
    shieldHost = host;
  }

  function removeShield() { removeNode(shieldHost); shieldHost = null; }

  function collectPageData() {
    var links = [];
    var anchors = document.querySelectorAll('a[href]');
    var n = Math.min(anchors.length, 500);
    for (var i = 0; i < n; i++) {
      var a = anchors[i];
      var href = a.href;
      if (!href) continue;
      links.push({ text: (a.textContent || '').trim().slice(0, 200), url: href });
    }
    var html = '';
    try { html = document.documentElement.outerHTML.slice(0, 300000); } catch (e) {}
    var text = '';
    try { text = (document.body ? document.body.innerText : '').slice(0, 100000); } catch (e) {}
    var title = '';
    try {
      var t = document.querySelector('title');
      if (t) title = t.textContent.trim();
    } catch {}
    return {
      url: location.href, https: location.protocol === 'https:',
      title: title, links: links, text: text, html: html,
    };
  }

  function escapeText(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function showModal(result) {
    if (modalHost) return;
    var host = document.createElement('div');
    host.id = 'scamshield-modal';
    host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;margin:0;padding:0;border:none;';
    var shadow = host.attachShadow({ mode: 'closed' });
    var rating = result.rating || 1;
    var label = result.label || 'Suspicious';
    var reasonsHtml = (result.reasons || []).map(function (r) { return '<li>' + escapeText(r) + '</li>'; }).join('');
    var summary = result.summary || '';
    var buttons = '<button id="ss-continue">' + NS.i18n.continueButton + '</button><button id="ss-skip">' + NS.i18n.skipButton + '</button>';
    shadow.innerHTML = '<style>.ss-card{max-width:420px;margin:auto;padding:20px;border:1px solid #ddd;border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,0.15);background:#fff;color:#1a1a1a;display:flex;flex-direction:column;gap:10px;}.ss-card h2{margin:0 0 8px;font-size:18px;color:#1a1a1a;}.ss-rating{font-size:15px;color:#1a1a1a;}.ss-card ul{margin:4px 0;padding-left:18px;text-align:left;color:#1a1a1a;}.ss-card p{margin:4px 0;color:#1a1a1a;}.ss-card li{color:#1a1a1a;}.ss-buttons{margin-top:8px;display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;}.ss-buttons button{border:1px solid #ccc;background:#fff;color:#1a1a1a;padding:8px 14px;border-radius:4px;cursor:pointer;font-size:13px;}.ss-buttons button#ss-skip{background:#f5f5f5;}</style><div class="ss-modal" role="alertdialog" aria-modal="true" aria-label="' + escapeText(label) + '"><div class="ss-card"><h2>' + NS.i18n.modalTitle + '</h2><div class="ss-rating">Rating <strong>' + rating + '/5</strong> — ' + escapeText(label) + '</div>' + (summary ? '<p style="color:#1a1a1a;margin:4px 0">' + escapeText(summary) + '</p>' : '') + (reasonsHtml ? '<ul>' + reasonsHtml + '</ul>' : '') + '<div class="ss-buttons">' + buttons + '</div></div></div>';
    (document.documentElement || document).appendChild(host);
    modalHost = host;
    var btnContinue = shadow.querySelector('#ss-continue');
    var btnSkip = shadow.querySelector('#ss-skip');
    if (btnContinue) btnContinue.addEventListener('click', function () { removeNode(modalHost); modalHost = null; });
    if (btnSkip) btnSkip.addEventListener('click', function () {
      browser.runtime.sendMessage({ type: M.SKIP_DOMAIN, domain: result.domain }).then(function () { removeNode(modalHost); modalHost = null; });
    });
    host.addEventListener('keydown', function (e) { if (e.key === 'Escape') { btnContinue && btnContinue.click(); } });
  }

  function showSafeModal(result) {
    if (modalHost) return;
    var host = document.createElement('div');
    host.id = 'scamshield-modal';
    host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;margin:0;padding:0;border:none;';
    var shadow = host.attachShadow({ mode: 'closed' });
    var rating = result.rating || 1;
    var summary = result.summary || '';
    var buttons = '<button id="ss-ok">' + NS.i18n.safeButton + '</button>';
    shadow.innerHTML = '<style>@import url("https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap");.ss-backdrop{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;padding:16px;animation:ss-fade .25s ease-out;}.ss-card{max-width:400px;width:100%;padding:28px 24px;border-radius:18px;box-shadow:0 12px 40px rgba(31,122,90,.18),0 2px 8px rgba(0,0,0,.06);background:#ffffff;color:#1a2e2a;display:flex;flex-direction:column;gap:12px;align-items:center;text-align:center;font-family:"Inter",system-ui,-apple-system,sans-serif;animation:ss-pop .3s cubic-bezier(.2,.8,.2,1);}.ss-icon{width:56px;height:56px;border-radius:50%;background:linear-gradient(135deg,#a8e6cf,#56c596);display:flex;align-items:center;justify-content:center;font-size:28px;color:#fff;box-shadow:0 6px 16px rgba(86,197,150,.35);}.ss-card h2{margin:6px 0 0;font-size:20px;font-weight:700;color:#1a2e2a;}.ss-rating{font-size:14px;font-weight:500;color:#4a7c6f;}.ss-card p{margin:4px 0;color:#4a5a56;font-size:14px;line-height:1.5;}.ss-buttons{margin-top:8px;display:flex;gap:10px;justify-content:center;flex-wrap:wrap;width:100%;}.ss-buttons button{border:none;border-radius:12px;padding:11px 20px;font-size:14px;font-weight:600;cursor:pointer;transition:transform .15s ease,box-shadow .15s ease,background .15s ease;}.ss-ok{background:linear-gradient(135deg,#56c596,#3aab7b);color:#fff;box-shadow:0 4px 12px rgba(86,197,150,.35);}.ss-ok:hover{transform:translateY(-1px);box-shadow:0 6px 16px rgba(86,197,150,.45);}.ss-ok:active{transform:translateY(0);}.ss-modal{background:rgba(20,40,35,.35);backdrop-filter:blur(2px);}@keyframes ss-fade{from{opacity:0;}to{opacity:1;}}@keyframes ss-pop{from{opacity:0;transform:scale(.92) translateY(8px);}to{opacity:1;transform:scale(1) translateY(0);}}@media (max-width:420px){.ss-card{padding:22px 18px;}.ss-card h2{font-size:18px;}}</style><div class="ss-modal ss-backdrop" role="alertdialog" aria-modal="true" aria-label="Safe"><div class="ss-card"><div class="ss-icon">🛡️</div><h2>Site Safety Check</h2><div class="ss-rating">Rating <strong>' + rating + '/5</strong> — Looking good!</div>' + (summary ? '<p>' + escapeText(summary) + '</p>' : '') + '<p>Our AI considers this website safe based on its current assessment.</p><div class="ss-buttons"><button id="ss-ok" class="ss-ok">Got it!</button></div></div></div>';
    (document.documentElement || document).appendChild(host);
    modalHost = host;
    var btnOk = shadow.querySelector('#ss-ok');
    if (btnOk) btnOk.addEventListener('click', function () { removeNode(modalHost); modalHost = null; });
    host.addEventListener('keydown', function (e) { if (e.key === 'Escape') { btnOk && btnOk.click(); } });
  }

  function removeModal() { removeNode(modalHost); modalHost = null; }

  function showNoApiKeyModal() {
    if (modalHost) return;
    var host = document.createElement('div');
    host.id = 'scamshield-modal';
    host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;margin:0;padding:0;border:none;';
    var shadow = host.attachShadow({ mode: 'closed' });
    shadow.innerHTML = '<style>.ss-card{max-width:420px;margin:auto;padding:20px;border:1px solid #ddd;border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,0.15);background:#fff;color:#1a1a1a;display:flex;flex-direction:column;gap:10px;}.ss-card h2{margin:0 0 8px;font-size:18px;color:#1a1a1a;}.ss-card p{margin:4px 0;color:#1a1a1a;}.ss-buttons{margin-top:8px;display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;}.ss-buttons button{border:1px solid #ccc;background:#fff;color:#1a1a1a;padding:8px 14px;border-radius:4px;cursor:pointer;font-size:13px;}</style><div class="ss-modal" role="alertdialog" aria-modal="true"><div class="ss-card"><h2>' + NS.i18n.apiKeyMissingTitle + '</h2><p>' + NS.i18n.apiKeyMissingBody + '</p><div class="ss-buttons"><button id="ss-continue">' + NS.i18n.continueButton + '</button></div></div></div>';
    (document.documentElement || document).appendChild(host);
    modalHost = host;
    var btnContinue = shadow.querySelector('#ss-continue');
    if (btnContinue) btnContinue.addEventListener('click', function () { removeNode(modalHost); modalHost = null; });
  }

  function main() {
    var domain = D.getRegistrableDomain(location.href);
    St.getVisitCount(domain).then(function (count) {
      return St.isSkipped(domain).then(function (skipped) {
        return St.getAiSettings().then(function (aiSettings) {
          var shouldScan = count < MAX_VISITS && !skipped && D.isScannableUrl(location.href) && aiSettings.aiScanEnabled && aiSettings.apiKey;
          if (!shouldScan) {
            if (!aiSettings.aiScanEnabled || !aiSettings.apiKey) {
              showNoApiKeyModal();
            }
            return;
          }
          fetchCss().then(function (css) {
            showShield(css);
            var facts = collectPageData();
            browser.runtime.sendMessage({ type: M.SCAN_PAGE_WITH_AI, url: location.href, pageFacts: { domFacts: { links: facts.links, text: facts.text }, html: facts.html } }).then(function (result) {
              removeShield();
              if (result && result.rating >= 2) showModal(result);
              else if (result && result.rating === 1) showSafeModal(result);
            }).catch(function (e) {
              removeShield();
            });
          });
        });
      });
    });
  }

  main();
})();

