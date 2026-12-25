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
    return L[rating] || L[2] || 'This site seems a little suspicious';
  }

  NS.ai = {
    buildScanPrompt, callAIApi, callAIApiWithModelFallback, isModelNotFoundError, parseAIResponse, verdictToRating, verdictToLabel,
  };
})(globalThis.ScamShield = globalThis.ScamShield || {});
