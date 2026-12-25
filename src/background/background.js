globalThis.ScamShield = globalThis.ScamShield || {};
(function (NS) {
  'use strict';
  const browser = globalThis.browser;
  if (!browser) return;
  const M = NS.messages;
  const St = NS.storage;
  const Ai = NS.ai;
  const C = NS.constants;
  const MAX_VISITS = C.MAX_VISITS_BEFORE_TRUST;

  const snapshot = new Map();
  let aiSettings = { apiKey: null, apiProvider: null, aiModel: null, aiScanEnabled: false };

  async function refreshSnapshot() {
    try {
      const [vc, sd, st] = await Promise.all([St.getVisitCounts(), St.getSkipDomains(), St.getAiSettings()]);
      const map = new Map();
      for (const [d, c] of Object.entries(vc || {})) {
        map.set(d, { visitCount: Number(c) || 0, skipped: Boolean((sd || {})[d]) });
      }
      snapshot.clear();
      for (const [k, v] of map) snapshot.set(k, v);
      aiSettings = st || { apiKey: null, apiProvider: null, aiModel: null, aiScanEnabled: false };
    } catch { /* fail open */ }
  }

  function snapshotEntry(domain) {
    return snapshot.get(domain) || { visitCount: 0, skipped: false };
  }

  async function shouldScanDomain(domain) {
    if (!domain) return false;
    const entry = snapshotEntry(domain);
    return entry.visitCount < MAX_VISITS && !entry.skipped;
  }

  async function callAiWithModelFallback(apiKey, provider, model, prompt) {
    const persist = aiSettings.apiProvider === provider && aiSettings.aiModel === model;
    return Ai.callAIApiWithModelFallback(apiKey, provider, model, prompt, (dm) => {
      if (persist) St.setAiModel(dm);
    });
  }

  async function scanPageWithAi(url, pageData) {
    if (!aiSettings.aiScanEnabled || !aiSettings.apiKey || !aiSettings.apiProvider) {
      return { verdict: 'unknown', confidence: 0, reasons: ['AI scanning not configured'], summary: 'No API key set.', rating: 2, label: C.RATING_LABELS[2] };
    }
    const model = aiSettings.aiModel || (C.PROVIDERS[aiSettings.apiProvider] && C.PROVIDERS[aiSettings.apiProvider].defaultModel);
    const prompt = Ai.buildScanPrompt(pageData);
    const result = await callAiWithModelFallback(aiSettings.apiKey, aiSettings.apiProvider, model, prompt);
    const rating = Ai.verdictToRating(result.verdict, result.confidence);
    const label = Ai.verdictToLabel(rating);
    return Object.assign({}, result, { rating, label });
  }

  // A site (scheme + host) is scanned once per browser session. Kept in session storage, so the
  // list of visited sites is never written to disk.
  const CACHE_SIZE = 500;
  const memoryCache = {};

  function sessionStore() {
    return (browser.storage && browser.storage.session) || (globalThis.chrome && globalThis.chrome.storage && globalThis.chrome.storage.session) || null;
  }
  async function readCache() {
    const store = sessionStore();
    if (!store) return memoryCache.scanCache || {};
    try { return (await store.get('scanCache')).scanCache || {}; } catch { return {}; }
  }
  async function writeCache(cache) {
    const store = sessionStore();
    if (!store) { memoryCache.scanCache = cache; return; }
    try { await store.set({ scanCache: cache }); } catch { /* fail open */ }
  }

  function siteKey(url) {
    try { return new URL(url).origin; } catch { return String(url); }
  }

  async function scanOnce(url, pageData) {
    const key = siteKey(url);
    const hit = (await readCache())[key];
    if (hit) return hit.result;
    const result = await scanPageWithAi(url, pageData);
    if (result.verdict !== 'unknown') {
      const cache = await readCache();
      cache[key] = { at: Date.now(), result: Object.assign({}, result, { raw: undefined }) };
      Object.keys(cache).sort((x, y) => cache[y].at - cache[x].at).slice(CACHE_SIZE).forEach((old) => delete cache[old]);
      await writeCache(cache);
    }
    return result;
  }

  // True once the popup for this site has been on screen. Also points the toolbar popup at this site.
  async function wasShown(url) {
    const entry = (await readCache())[siteKey(url)];
    if (!entry || !entry.shown) return false;
    const r = entry.result;
    await St.setLastResult({
      domain: NS.domain.getRegistrableDomain(url) || '', url, rating: r.rating, label: r.label,
      reasons: r.reasons || [], trust: 'Unknown', reviewSummary: null, scannedAt: new Date(entry.at).toISOString(),
    });
    return true;
  }

  async function markShown(url) {
    const cache = await readCache();
    const entry = cache[siteKey(url)];
    if (!entry) return;
    entry.shown = true;
    await writeCache(cache);
  }

  async function buildScanResult(url, pageFacts) {
    const domFacts = pageFacts && pageFacts.domFacts ? pageFacts.domFacts : { links: [], text: '' };
    const html = pageFacts && pageFacts.html ? pageFacts.html : '';
    const text = domFacts.text || html;
    const links = domFacts.links || [];
    let title = '';
    try {
      const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      if (m) title = m[1].replace(/<[^>]*>/g, '').trim();
    } catch {}
    const https = /^https:/i.test(url);
    const pageData = { url, domain: NS.domain.getRegistrableDomain(url) || '', https, title, text: truncateText(text, 4000), links: links.slice(0, 50) };
    const aiResult = await scanOnce(url, pageData);
    const result = {
      domain: pageData.domain, url, rating: aiResult.rating, label: aiResult.label,
      points: aiResult.rating, reasons: aiResult.reasons || [], trust: 'Unknown',
      reviewSummary: null, productPage: false, scannedAt: new Date(Date.now()).toISOString(),
      aiResult: aiResult,
    };
    await St.setLastResult({
      domain: result.domain, url: result.url, rating: result.rating, label: result.label,
      reasons: result.reasons, trust: result.trust, reviewSummary: result.reviewSummary,
      scannedAt: result.scannedAt,
    });
    return result;
  }

  function truncateText(s, n) {
    s = String(s || '');
    if (s.length <= n) return s;
    return s.slice(0, n) + '...';
  }

  let ready = null;

  async function onMessage(msg) {
    const type = msg && msg.type;
    try {
      await ready;
      switch (type) {
        case M.GET_SITE_STATE: {
          const url = msg && msg.url;
          const domain = NS.domain.getRegistrableDomain(url);
          const entry = snapshotEntry(domain);
          const scannable = NS.domain.isScannableUrl(url);
          return {
            shouldScan: entry.visitCount < MAX_VISITS && !entry.skipped && scannable && aiSettings.aiScanEnabled,
            visitCount: entry.visitCount, skipped: entry.skipped,
            settings: { aiScanEnabled: aiSettings.aiScanEnabled, apiConfigured: Boolean(aiSettings.apiKey) },
          };
        }
        case M.SCAN_PAGE: return await buildScanResult(msg.url, msg.pageFacts || {});
        case M.SCAN_PAGE_WITH_AI: return await buildScanResult(msg.url, msg.pageFacts || {});
        case M.WAS_SHOWN: return await wasShown(msg.url);
        case M.MARK_SHOWN: await markShown(msg.url); return { ok: true };
        case M.GET_LAST_RESULT: return await St.getLastResult();
        case M.GET_AI_SETTINGS: return aiSettings;
        case M.OPEN_SETUP: openSetupPage(); return { ok: true };
        case M.SET_API_KEY: {
          await St.setApiKey(msg && msg.key);
          await writeCache({});
          await refreshSnapshot();
          return { ok: true };
        }
        case M.SET_API_PROVIDER: {
          await St.setApiProvider(msg && msg.provider);
          await writeCache({});
          await refreshSnapshot();
          return { ok: true };
        }
        case M.SET_AI_MODEL: {
          await St.setAiModel(msg && msg.model);
          await writeCache({});
          await refreshSnapshot();
          return { ok: true };
        }
        case M.SET_AI_SCAN_ENABLED: {
          await St.setAiScanEnabled(!!(msg && msg.enabled));
          await refreshSnapshot();
          return { ok: true };
        }
        case M.SET_DOMAIN_AGE_ENABLED: {
          await St.setSettings({ domainAgeEnabled: !!(msg && msg.enabled) });
          await refreshSnapshot();
          return { ok: true };
        }
        case M.TEST_API_KEY: {
          try {
            const prov = C.PROVIDERS[msg && msg.provider];
            const model = msg && msg.model || (prov && prov.defaultModel);
            const test = await callAiWithModelFallback(msg && msg.key, msg && msg.provider, model, 'Say "ok" if you can read this.');
            return { ok: true, response: test.summary || test.raw || '' };
          } catch (e) { return { ok: false, error: e.message }; }
        }
        case M.RESET_VISITS:
          await St.resetVisits();
          await writeCache({});
          await refreshSnapshot();
          return { ok: true };
        case M.SKIP_DOMAIN:
          await St.addSkip(msg.domain);
          await refreshSnapshot();
          return { ok: true };
        case M.UNSKIP_DOMAIN:
          await St.removeSkip(msg.domain);
          await refreshSnapshot();
          return { ok: true };
        case M.LIST_SKIP_DOMAINS:
          return await St.listSkipDomains();
      }
    } catch (err) {
      console.error('ScamShield background message error:', err);
    }
    return undefined;
  }

  async function onNavigationCompleted(details) {
    if (details.frameId !== 0) return;
    const url = details.url;
    if (!NS.domain.isScannableUrl(url)) return;
    const domain = NS.domain.getRegistrableDomain(url);
    if (!domain) return;
    try {
      const count = await St.incrementVisit(domain);
      const entry = snapshotEntry(domain);
      entry.visitCount = count;
      snapshot.set(domain, entry);
    } catch { /* fail open */ }
  }

  function openSetupPage() {
    try {
      browser.tabs.create({ url: browser.runtime.getURL('setup/setup.html') });
    } catch (e) {}
  }

  async function onInstalled(details) {
    if (details && details.reason === 'install') {
      openSetupPage();
    }
  }

  function init() {
    ready = refreshSnapshot();
    browser.storage.onChanged.addListener(refreshSnapshot);
    browser.runtime.onMessage.addListener(onMessage);
    browser.webNavigation.onCompleted.addListener(onNavigationCompleted);
    if (browser.runtime.onInstalled) {
      browser.runtime.onInstalled.addListener(onInstalled);
    }
  }

  NS.background = { init, openSetupPage, scanPageWithAi, buildScanResult };
})(globalThis.ScamShield = globalThis.ScamShield || {});
