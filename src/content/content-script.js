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
  var SHIELD_TIMEOUT_MS = C.SHIELD_TIMEOUT_MS;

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
    shadow.innerHTML = '<style>' + (css || '') + '</style><div class="ss-shield" role="status" aria-live="polite"><div class="ss-spinner"></div><p>' + NS.i18n.shieldChecking + '</p></div>';
    (document.documentElement || document).appendChild(host);
    shieldHost = host;
  }

  function removeShield() { removeNode(shieldHost); shieldHost = null; }

  function collectDomFacts() {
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
    var ldJson = document.querySelector('script[type="application/ld+json"]');
    var hasProductSchema = Boolean(ldJson && /"@type"\s*:\s*"Product"/i.test(ldJson.textContent || ''));
    var fullscreenEl = document.fullscreenElement;
    var hasClose = fullscreenEl ? fullscreenEl.querySelector('button,[aria-label*="close" i],[class*="close" i]') : null;
    return {
      url: location.href, https: location.protocol === 'https:',
      links: links, text: text, html: html,
      hasAddToCart: Boolean(document.querySelector('[data-add-to-cart],[class*="add-to-cart" i],[class*="add" i]')),
      hasCheckout: Boolean(document.querySelector('[class*="checkout" i],[data-checkout]')),
      hasPrice: Boolean(document.querySelector('[itemprop="price"],[class*="price" i],[data-price]')),
      hasCurrency: Boolean(document.querySelector('[itemprop="priceCurrency"],[class*="currency" i]')),
      hasProductSchema: hasProductSchema,
      timerElements: document.querySelectorAll('[class*="countdown" i],[class*="timer" i],[data-timer]').length,
      beforeUnload: false, repeatedPrompts: false,
      fullscreenOverlay: Boolean(fullscreenEl && !hasClose),
      noCloseOverlay: false, blockingOverlay: false,
    };
  }

  function withTimeout(promise, ms) {
    var timeout = new Promise(function (resolve) { setTimeout(resolve, ms); });
    return Promise.race([promise, timeout]);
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
    var reviewHtml = '';
    var showSearch = false;
    if (result.reviewSummary) {
      var rs = result.reviewSummary;
      reviewHtml = '<p>' + NS.i18n.format(NS.i18n.reviewSummary, { oneStar: rs.oneStar || 0, twoStar: rs.twoStar || 0 }) + '</p><p><strong>Trust:</strong> ' + escapeText(rs.trust || 'Unknown') + '</p>';
      if (rs.warning) reviewHtml += '<p style="color:#b00000;margin:6px 0">' + NS.i18n.reviewWarning + '</p>';
      showSearch = Boolean(rs.complaints > 0);
    }
    var buttons = '<button id="ss-continue">' + NS.i18n.continueButton + '</button><button id="ss-skip">' + NS.i18n.skipButton + '</button>';
    if (showSearch) buttons += '<button id="ss-search">' + NS.i18n.searchReviewsButton + '</button>';
    shadow.innerHTML = '<style>.ss-card{max-width:420px;margin:auto;padding:20px;border:1px solid #ddd;border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,0.15);background:#fff;color:#1a1a1a;display:flex;flex-direction:column;gap:10px;}.ss-card h2{margin:0 0 8px;font-size:18px;color:#1a1a1a;}.ss-rating{font-size:15px;color:#1a1a1a;}.ss-card ul{margin:4px 0;padding-left:18px;text-align:left;color:#1a1a1a;}.ss-card p{margin:4px 0;color:#1a1a1a;}.ss-card li{color:#1a1a1a;}.ss-buttons{margin-top:8px;display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;}.ss-buttons button{border:1px solid #ccc;background:#fff;color:#1a1a1a;padding:8px 14px;border-radius:4px;cursor:pointer;font-size:13px;}.ss-buttons button#ss-skip{background:#f5f5f5;}.ss-buttons button#ss-search{background:#1a73e8;color:#fff;border-color:#1a73e8;}</style><div class="ss-modal" role="alertdialog" aria-modal="true" aria-label="' + escapeText(label) + '"><div class="ss-card"><h2>' + NS.i18n.modalTitle + '</h2><div class="ss-rating">Rating <strong>' + rating + '/5</strong> — ' + escapeText(label) + '</div>' + (reasonsHtml ? '<ul>' + reasonsHtml + '</ul>' : '') + reviewHtml + '<div class="ss-buttons">' + buttons + '</div></div></div>';
    (document.documentElement || document).appendChild(host);
    modalHost = host;
    var btnContinue = shadow.querySelector('#ss-continue');
    var btnSkip = shadow.querySelector('#ss-skip');
    var btnSearch = shadow.querySelector('#ss-search');
    if (btnContinue) btnContinue.addEventListener('click', function () { removeNode(modalHost); modalHost = null; });
    if (btnSkip) btnSkip.addEventListener('click', function () {
      browser.runtime.sendMessage({ type: M.SKIP_DOMAIN, domain: result.domain }).then(function () { removeNode(modalHost); modalHost = null; });
    });
    if (btnSearch) btnSearch.addEventListener('click', function () {
      var query = encodeURIComponent('"' + escapeText(result.domain) + '" reviews');
      browser.tabs.create({ url: 'https://www.google.com/search?q=' + query });
    });
    host.addEventListener('keydown', function (e) { if (e.key === 'Escape') { btnContinue && btnContinue.click(); } });
  }

  function removeModal() { removeNode(modalHost); modalHost = null; }

  function main() {
    var domain = D.getRegistrableDomain(location.href);
    St.getVisitCount(domain).then(function (count) {
      return St.isSkipped(domain).then(function (skipped) {
        var shouldScan = count < MAX_VISITS && !skipped && D.isScannableUrl(location.href);
        if (!shouldScan) return;
        fetchCss().then(function (css) {
          showShield(css);
          var deadline = Date.now() + SHIELD_TIMEOUT_MS;
          var facts = collectDomFacts();
          var reviewPromise = Promise.resolve(null);
          if (facts.productPage) {
            var links = NS.signals.collectSameSiteReviewLinks(facts.html || '', location.href, C.MAX_REVIEW_PAGES);
            var remaining = Math.max(0, deadline - Date.now());
            reviewPromise = NS.review.fetchReviewSnippets(links, remaining).then(function (snippets) {
              var local = NS.signals.extractReviewSnippets(facts.html || '');
              var all = local.concat(snippets).slice(0, C.TARGET_ONE_STAR + C.TARGET_TWO_STAR);
              return NS.review.summarizeReviews(all);
            });
          }
          reviewPromise.then(function (reviewSummary) {
            var remaining = Math.max(0, deadline - Date.now());
            if (remaining <= 0) { removeShield(); return; }
            var pageFacts = { url: location.href, html: facts.html, domFacts: facts, reviewSummary: reviewSummary };
            return withTimeout(browser.runtime.sendMessage({ type: M.SCAN_PAGE, url: location.href, pageFacts: pageFacts }), remaining);
          }).then(function (result) {
            removeShield();
            if (result && result.rating >= 2) showModal(result);
          }).catch(function (e) { removeShield(); });
        });
      });
    });
  }

  main();
})();
