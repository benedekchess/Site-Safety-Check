globalThis.ScamShield = globalThis.ScamShield || {};
(function (NS) {
  'use strict';
  const D = NS.domain || {};
  const C = NS.constants || {};
  const DISCOUNT_WARN_PERCENT = C.DISCOUNT_WARN_PERCENT != null ? C.DISCOUNT_WARN_PERCENT : 80;
  const BRANDS = [
    'amazon','paypal','apple','microsoft','google','facebook','netflix','instagram',
    'twitter','linkedin','snapchat','reddit','whatsapp','telegram','roblox','steam',
    'coinbase','binance','chase','bankofamerica','wellsfargo','citibank','capitalone',
    'hsbc','barclays','ebay','aliexpress','etsy','shopify','dropbox','onedrive',
    'playstation','xbox','spotify','dhl','fedex','ups',
  ];
  const SUSPICIOUS_SUFFIXES = new Set([
    'login','logins','signin','signup','secure','verification','verify','account',
    'accounts','update','confirm','confirmation','support','help','panel','portal',
    'wallet','checkout','billing','safety','alert','warning','security','auth',
    'session','customer','service','official','direct',
  ]);
  function normalizeBrand(b) { return String(b || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
  const BRAND_KEYS = BRANDS.map(normalizeBrand);
  function levenshtein(a, b) {
    const m = a.length, n = b.length;
    const dp = [];
    for (let i = 0; i <= m; i++) dp[i] = [i];
    for (let j = 0; j <= n; j++) dp[0][j] = j;
    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        if (a[i - 1] === b[j - 1]) dp[i][j] = dp[i - 1][j - 1];
        else dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + 1);
      }
    }
    return dp[m][n];
  }
  function isTyposquat(label, brand) {
    if (label === brand) return false;
    if (Math.abs(label.length - brand.length) > 2) return false;
    if (label.length < brand.length - 1) return false;
    return levenshtein(label, brand) <= 2;
  }
  function detectHttps(url) {
    try { return new URL(url).protocol === 'https:'; } catch { return false; }
  }
  function detectBlocklist(domain, blocklist) {
    const list = blocklist && Array.isArray(blocklist.domains) ? blocklist.domains : [];
    const d = D.normalizeDomain(domain);
    if (!d) return false;
    return list.some((entry) => {
      const e = D.normalizeDomain(typeof entry === 'string' ? entry : (entry && entry.domain));
      return e && (e === d || d.endsWith('.' + e));
    });
  }
  function detectLookalike(domain) {
    const host = D.normalizeDomain(domain);
    if (!host) return { lookalike: false, brand: null, reason: null };
    const regLabel = D.firstLabel(host);
    const labels = host.split('.');
    for (let i = 0; i < BRANDS.length; i++) {
      const bn = BRAND_KEYS[i];
      if (!bn) continue;
      const brand = BRANDS[i];
      if (regLabel === bn) continue;
      if (isTyposquat(regLabel, bn)) return { lookalike: true, brand, reason: 'The domain name resembles "' + brand + '".' };
      const rem = regLabel.slice(bn.length);
      if (regLabel.startsWith(bn) && rem && (SUSPICIOUS_SUFFIXES.has(rem) || /[-_]/.test(rem) || /\d/.test(rem))) {
        return { lookalike: true, brand, reason: 'The domain name appends a suspicious word to "' + brand + '".' };
      }
      for (const lab of labels) {
        if (lab === regLabel) continue;
        if (lab === bn || isTyposquat(lab, bn)) {
          return { lookalike: true, brand, reason: 'The domain uses "' + brand + '" in a subdomain position.' };
        }
      }
    }
    return { lookalike: false, brand: null, reason: null };
  }
  function detectCountdown(html, domFacts) {
    const text = String((domFacts && domFacts.text) || html || '');
    const timerCount = Number(domFacts && domFacts.timerElements) || 0;
    const patterns = [
      /offer\s+ends?\s+in/i, /expires?\s+in/i, /sale\s+ends?\s+in/i,
      /countdown/i, /\btimer\b/i, /only\s+\d+\s+(hours?|minutes?|seconds?|days?)\s+left/i,
      /last\s+chance/i, /limited\s+time\s+offer/i,
    ];
    const hit = patterns.some((p) => p.test(text));
    return Boolean(hit || (timerCount > 0 && /countdown|\btimer\b/i.test(text)));
  }
  const SUSPICIOUS_WORDS = /verify\s+(your|my)\s+account|update\s+(your|my)\s+(payment|card|billing)|confirm\s+(your|my)\s+(identity|account|email)|click\s+here\s+to\s+(continue|verify|update|secure)|secure\s+(login|account|checkout)|recover\s+(your|my)\s+account|unusual\s+(activity|sign.in|login)|suspended\s+account|update\s+your\s+payment/i;
  function detectFakeRedirectButtons(links, currentDomain) {
    const current = currentDomain ? D.getRegistrableDomain(currentDomain) : '';
    const matches = [];
    for (const link of links || []) {
      const text = String(link && link.text || '');
      if (!SUSPICIOUS_WORDS.test(text)) continue;
      const href = link && link.url || '';
      let linkDomain = '';
      try { linkDomain = D.getRegistrableDomain(href); } catch {}
      if (!linkDomain) continue;
      if (linkDomain !== current) matches.push({ text: text.slice(0, 200), url: href });
    }
    return { count: matches.length, matches };
  }
  function detectObstructiveScript(domFacts) {
    if (!domFacts) return false;
    return Boolean(domFacts.beforeUnload || domFacts.repeatedPrompts || domFacts.fullscreenOverlay || domFacts.noCloseOverlay || domFacts.blockingOverlay);
  }
  function detectPressureTactics(text) {
    const t = String(text || '');
    const patterns = [
      /act\s+now/i,
      /do\s+not\s+(?:delay|wait)/i,
      /final\s+warning/i,
      /account\s+will\s+be\s+(?:suspended|closed|deleted)/i,
      /your\s+account\s+will\s+be/i,
      /suspended\s+within/i,
      /urgent[:\s-]+(?:action|attention|verify|update|confirm|secure|issue|problem|security)/i,
      /(?:account|order|payment|billing)\s+urgent/i,
      /immediately\s+(?:verify|update|confirm|action|secure|login|respond|contact)/i,
      /limited\s+time\s+(?:offer|deal|sale|promotion|window)/i,
      /(?:offer|sale|promotion)\s+ends?\s+in/i,
      /hurry\s+(?:before|to\s+(?:act|buy|order|claim|verify|secure|update|confirm))/i,
      /action\s+required/i,
    ];
    return patterns.some((p) => p.test(t));
  }
  const POLICY = /privacy\s*policy|terms\s+of\s+(service|use)|cookie\s+policy|about\s+us|support/i;
  const CONTACT_LINK = /contact\b/i;
  const CONTACT_TEXT = /contact\s+(?:us|page)\b/i;
  function detectMissingPolicies(links, text) {
    let found = false;
    for (const link of links || []) {
      const t = String((link && link.text || '') + ' ' + (link && link.url || ''));
      if (POLICY.test(t) || CONTACT_LINK.test(t)) { found = true; break; }
    }
    if (!found && text) { if (POLICY.test(text) || CONTACT_TEXT.test(text)) found = true; }
    return !found;
  }
  function detectLargeDiscount(text, domFacts) {
    const src = String((domFacts && domFacts.discountText) || text || '');
    let max = 0;
    const re = /(\d{1,3})\s*%\s*(off|discount|reduction|save)/gi;
    let m;
    while ((m = re.exec(src))) { const v = parseInt(m[1], 10); if (v > max) max = v; }
    if (max >= DISCOUNT_WARN_PERCENT) return true;
    if (domFacts && domFacts.discountPercent != null && Number(domFacts.discountPercent) >= DISCOUNT_WARN_PERCENT) return true;
    if (/(?:huge|massive|unbelievable|crazy)\s+(?:discount|sale|off)/i.test(src)) return true;
    return false;
  }
  function detectProductPage(domFacts) {
    if (!domFacts) return false;
    return Boolean(domFacts.hasAddToCart || domFacts.hasCheckout || (domFacts.hasPrice && domFacts.hasCurrency) || domFacts.hasProductSchema);
  }
  function extractReviewSnippets(html) {
    const out = [];
    if (!html) return out;
    const ratings = [];
    const ratingRe = /"reviewRating"\s*:\s*\{[\s\S]{0,300}?"@value"\s*:\s*([1-5])/gi;
    let rm;
    while ((rm = ratingRe.exec(html))) ratings.push(Math.min(5, Math.max(1, parseInt(rm[1], 10))));
    const bodies = [];
    const bodyRe = /"reviewBody"\s*:\s*"((?:\\.|[^"\\])*)"/gi;
    let bm;
    while ((bm = bodyRe.exec(html))) bodies.push(bm[1].replace(/\\(.)/g, '$1'));
    const n = Math.min(ratings.length, bodies.length);
    for (let i = 0; i < n; i++) out.push({ rating: ratings[i], text: bodies[i] });
    return out;
  }
  function collectSameSiteReviewLinks(html, pageUrl, maxPages) {
    const out = [];
    if (!html || !pageUrl) return out;
    let base;
    try { base = new URL(pageUrl); } catch { return out; }
    const current = D.getRegistrableDomain(base.href);
    const re = /<a\s+[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = re.exec(html))) {
      const href = m[1];
      const text = (m[2] || '').replace(/<[^>]*>/g, '').trim();
      let url;
      try { url = new URL(href, base.href).href; } catch { continue; }
      try { if (D.getRegistrableDomain(url) !== current) continue; } catch { continue; }
      if (!/review/.test((text + ' ' + href).toLowerCase())) continue;
      out.push(url);
      if (out.length >= maxPages) break;
    }
    return out;
  }
  function domFactsFromHtml(html) {
    const src = String(html || '');
    const text = src.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    const links = [];
    const re = /<a\s+[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = re.exec(src))) {
      links.push({ text: (m[2] || '').replace(/<[^>]*>/g, '').trim().slice(0, 200), url: m[1] });
      if (links.length >= 500) break;
    }
    return {
      links, text,
      hasAddToCart: /add\s*[‑-]?\s*to\s*cart|add to basket|buy now/i.test(src),
      hasCheckout: /checkout|place.order|complete.purchase/i.test(src),
      hasPrice: /itemprop\s*=\s*["']price["']|class\s*=\s*["'][^"']*\bprice\b/i.test(src),
      hasCurrency: /itemprop\s*=\s*["']priceCurrency["']/i.test(src),
      hasProductSchema: /"@type"\s*:\s*"Product"/i.test(src),
      timerElements: (src.match(/class\s*=\s*["'][^"']*(?:countdown|timer)[^"']*["']/gi) || []).length,
      beforeUnload: false, repeatedPrompts: false, fullscreenOverlay: false, noCloseOverlay: false, blockingOverlay: false,
    };
  }
  NS.signals = {
    detectHttps, detectBlocklist, detectLookalike, detectCountdown,
    detectFakeRedirectButtons, detectObstructiveScript, detectPressureTactics,
    detectMissingPolicies, detectLargeDiscount, detectProductPage,
    extractReviewSnippets, collectSameSiteReviewLinks, domFactsFromHtml,
    BRANDS, SUSPICIOUS_SUFFIXES,
  };
})(globalThis.ScamShield = globalThis.ScamShield || {});
