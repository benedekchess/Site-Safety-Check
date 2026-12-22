globalThis.ScamShield = globalThis.ScamShield || {};
(function (NS) {
  'use strict';
  const browser = globalThis.browser;
  if (!browser) return;
  const M = NS.messages;
  const St = NS.storage;
  const An = NS.analyze;
  const Sg = NS.signals;
  const C = NS.constants;
  const MAX_VISITS = C.MAX_VISITS_BEFORE_TRUST;

  const snapshot = new Map();
  let domainAgeEnabled = false;
  let rdapPermissionGranted = false;
  let blocklist = { version: 0, updated: '', domains: [] };

  async function refreshSnapshot() {
    try {
      const [vc, sd, st] = await Promise.all([St.getVisitCounts(), St.getSkipDomains(), St.getSettings()]);
      const map = new Map();
      for (const [d, c] of Object.entries(vc || {})) {
        map.set(d, { visitCount: Number(c) || 0, skipped: Boolean((sd || {})[d]) });
      }
      snapshot.clear();
      for (const [k, v] of map) snapshot.set(k, v);
      domainAgeEnabled = Boolean(st && st.domainAgeEnabled);
    } catch { /* fail open */ }
  }

  function snapshotEntry(domain) {
    return snapshot.get(domain) || { visitCount: 0, skipped: false };
  }

  async function loadBlocklist() {
    try {
      const res = await fetch(browser.runtime.getURL('data/blocklist.json'));
      if (res.ok) blocklist = await res.json();
    } catch { blocklist = { version: 0, updated: '', domains: [] }; }
    return blocklist;
  }

  async function shouldScanDomain(domain) {
    if (!domain) return false;
    const entry = snapshotEntry(domain);
    return entry.visitCount < MAX_VISITS && !entry.skipped;
  }

  async function lookupRdap(domain) {
    const cache = await St.getRdapCache();
    const entry = cache[domain];
    const now = Date.now();
    if (entry && entry.status === 'ok' && now - new Date(entry.checkedAt).getTime() < C.RDAP_CACHE_TTL_MS) return entry;
    let result = { registeredAt: null, checkedAt: new Date(now).toISOString(), status: 'unknown' };
    if (domainAgeEnabled && rdapPermissionGranted) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), C.RDAP_TIMEOUT_MS);
        const res = await fetch('https://rdap.org/domain/' + encodeURIComponent(domain), { signal: controller.signal });
        clearTimeout(timeout);
        if (res.ok) {
          const json = await res.json();
          const events = json.events || [];
          const reg = events.find((e) => e.eventAction === 'registration');
          if (reg && reg.eventDate) result.registeredAt = reg.eventDate;
          result.status = result.registeredAt ? 'ok' : 'unknown';
        }
      } catch { result.status = 'error'; }
    }
    result.checkedAt = new Date(Date.now()).toISOString();
    await St.setRdapCacheEntry(domain, result);
    return result;
  }

  function domainAgeDays(entry) {
    if (!entry || entry.status !== 'ok' || !entry.registeredAt) return null;
    return (Date.now() - new Date(entry.registeredAt).getTime()) / 86400000;
  }

  async function buildScanResult(url, pageFacts) {
    const domFacts = pageFacts && pageFacts.domFacts ? pageFacts.domFacts : Sg.domFactsFromHtml(pageFacts && pageFacts.html || '');
    const html = pageFacts && pageFacts.html ? pageFacts.html : '';
    const analysis = An.analyzePage({ url, html, domFacts, blocklist });
    const reviewSummary = pageFacts && pageFacts.reviewSummary;
    if (domainAgeEnabled && rdapPermissionGranted) {
      const rdap = await lookupRdap(analysis.domain);
      const days = domainAgeDays(rdap);
      if (days != null && days < C.YOUNG_DOMAIN_DAYS) {
        analysis.signals.youngDomain = true;
        analysis.score = Sc.scoreSignals(analysis.signals);
      }
    }
    if (reviewSummary) {
      analysis.review = reviewSummary;
      analysis.trust = reviewSummary.trust;
      if (reviewSummary.warning) {
        analysis.signals.reviewWarning = true;
        analysis.score = Sc.scoreSignals(analysis.signals);
      }
    }
    const result = {
      domain: analysis.domain, url, rating: analysis.score.rating, label: analysis.score.label,
      points: analysis.score.points, reasons: analysis.score.reasons, trust: analysis.trust,
      reviewSummary: analysis.review, productPage: analysis.productPage,
      scannedAt: new Date(Date.now()).toISOString(),
    };
    await St.setLastResult({
      domain: result.domain, url: result.url, rating: result.rating, label: result.label,
      reasons: result.reasons, trust: result.trust, reviewSummary: result.reviewSummary,
      scannedAt: result.scannedAt,
    });
    return result;
  }

  async function onMessage(msg) {
    const type = msg && msg.type;
    try {
      switch (type) {
        case M.GET_SITE_STATE: {
          const url = msg && msg.url;
          const domain = NS.domain.getRegistrableDomain(url);
          const entry = snapshotEntry(domain);
          const scannable = Sg.isScannableUrl(url);
          return {
            shouldScan: entry.visitCount < MAX_VISITS && !entry.skipped && scannable,
            visitCount: entry.visitCount, skipped: entry.skipped,
            settings: { domainAgeEnabled },
          };
        }
        case M.SCAN_PAGE: return await buildScanResult(msg.url, msg.pageFacts || {});
        case M.GET_LAST_RESULT: return await St.getLastResult();
        case M.SET_DOMAIN_AGE_ENABLED: {
          const enabled = Boolean(msg && msg.enabled);
          let granted = false;
          if (enabled) {
            try { granted = await browser.permissions.request({ origins: ['https://*/*'] }); } catch { granted = false; }
            if (granted) { domainAgeEnabled = true; rdapPermissionGranted = true; await St.setSettings({ domainAgeEnabled: true }); }
          } else {
            domainAgeEnabled = false; rdapPermissionGranted = false; await St.setSettings({ domainAgeEnabled: false });
          }
          return { ok: true, permissionGranted: granted };
        }
        case M.RESET_VISITS:
          await St.resetVisits();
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
    if (!Sg.isScannableUrl(url)) return;
    const domain = NS.domain.getRegistrableDomain(url);
    if (!domain) return;
    try {
      const count = await St.incrementVisit(domain);
      const entry = snapshotEntry(domain);
      entry.visitCount = count;
      snapshot.set(domain, entry);
    } catch { /* fail open */ }
  }

  function domFactsFromHtmlForBlocking(html) {
    return Sg.domFactsFromHtml(html);
  }

  async function onBeforeRequest(details) {
    if (!browser.webRequest || !browser.webRequest.filterResponseData) return;
    if (details.type !== 'main_frame') return;
    const url = details.url;
    if (!Sg.isScannableUrl(url)) return;
    const domain = NS.domain.getRegistrableDomain(url);
    if (!(await shouldScanDomain(domain))) return;
    let filter;
    try { filter = browser.webRequest.filterResponseData(details.requestId); } catch { return; }
    const chunks = [];
    const done = new Promise((resolve) => { filter.onstop = resolve; });
    filter.ondata = (event) => { if (event.data) chunks.push(event.data); };
    await done;
    try {
      let html = '';
      const decoder = new TextDecoder();
      for (const c of chunks) html += decoder.decode(c, { stream: true });
      html += decoder.decode();
      const analysis = An.analyzePage({ url, html, domFacts: Sg.domFactsFromHtml(html), blocklist });
      if (domainAgeEnabled && rdapPermissionGranted) {
        const rdap = await lookupRdap(analysis.domain);
        const days = domainAgeDays(rdap);
        if (days != null && days < C.YOUNG_DOMAIN_DAYS) {
          analysis.signals.youngDomain = true;
          analysis.score = Sc.scoreSignals(analysis.signals);
        }
      }
      if (analysis.score.rating >= 2) {
        const result = {
          domain: analysis.domain, url, rating: analysis.score.rating, label: analysis.score.label,
          points: analysis.score.points, reasons: analysis.score.reasons, trust: analysis.trust,
          reviewSummary: null, productPage: analysis.productPage,
          scannedAt: new Date(Date.now()).toISOString(),
        };
        const warningUrl = browser.runtime.getURL('warning/warning.html') + '#' + encodeURIComponent(JSON.stringify(result));
        filter.redirectTo(warningUrl);
      } else {
        const encoder = new TextEncoder();
        const original = new Uint8Array(chunks.reduce((acc, c) => acc.concat(Array.from(c)), []));
        filter.write(original);
        filter.end();
      }
    } catch { /* fail open */ }
    try { filter.disconnect(); } catch {}
  }

  function init() {
    refreshSnapshot();
    loadBlocklist();
    browser.storage.onChanged.addListener(refreshSnapshot);
    browser.runtime.onMessage.addListener(onMessage);
    browser.webNavigation.onCompleted.addListener(onNavigationCompleted);
    if (browser.webRequest && browser.webRequest.filterResponseData) {
      browser.webRequest.onBeforeRequest.addListener(onBeforeRequest, {
        urls: ['<all_urls>'], types: ['main_frame'],
        extraInfoSpec: ['blocking'],
      });
    }
  }

  NS.background = { init, lookupRdap, buildScanResult };
})(globalThis.ScamShield = globalThis.ScamShield || {});
