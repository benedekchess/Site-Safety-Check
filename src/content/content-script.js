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
  if (D.isSearchPage(location.href)) return;

  var shieldHost = null;
  var modalHost = null;
  var cssPromise = null;
  var theme = NS.theme.normalize(null);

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
    NS.theme.apply(host, theme);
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

  // The script starts before the page has any content, so wait for it to load before reading it.
  // The cap keeps a page that never finishes loading from going unscanned.
  function whenLoaded() {
    return new Promise(function (resolve) {
      if (document.readyState === 'complete') { resolve(); return; }
      var done = function () { clearTimeout(timer); resolve(); };
      var timer = setTimeout(done, 8000);
      window.addEventListener('load', done, { once: true });
    });
  }

  function escapeText(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function positionStyle(position) {
    switch (position) {
      case 'top-center': return 'left:50%;transform:translateX(-50%);';
      case 'top-right': return 'right:20px;';
      case 'top-left':
      default: return 'left:20px;';
    }
  }

  function showModal(result, position) {
    if (modalHost) return;
    var host = document.createElement('div');
    host.id = 'scamshield-modal';
    host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;margin:0;padding:0;border:none;';
    NS.theme.apply(host, theme);
    var shadow = host.attachShadow({ mode: 'closed' });
    var rating = result.rating || 1;
    NS.theme.applyRating(host, theme, rating);
    var label = C.RATING_LABELS[rating] || result.label;
    var reasonsHtml = (result.reasons || []).map(function (r) { return '<li>' + escapeText(r) + '</li>'; }).join('');
    var summary = result.summary || '';
    var buttons = '<button id="ss-continue">' + NS.i18n.continueButton + '</button><button id="ss-skip">' + NS.i18n.skipButton + '</button>';
    var isDangerous = rating >= 4;
    var isSuspicious = rating >= 2;
    var borderColor = isDangerous ? 'var(--ss-danger)' : (isSuspicious ? 'var(--ss-warning)' : 'var(--ss-safe)');
    var posStyle = positionStyle(position);
    shadow.innerHTML = '<style>.ss-card{max-width:420px;padding:20px;border:1px solid var(--ss-border);border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,0.15);background:var(--ss-bg);color:var(--ss-text);zoom:var(--ss-scale);max-height:80vh;overflow:auto;display:flex;flex-direction:column;gap:10px;position:fixed;top:20px;z-index:2147483648;' + posStyle + 'border-color:' + borderColor + ';}.ss-card h2{margin:0 0 8px;font-size:18px;color:var(--ss-text);}.ss-rating{font-size:15px;color:var(--ss-text);}.ss-card ul{margin:4px 0;padding-left:18px;text-align:left;color:var(--ss-text);}.ss-card p{margin:4px 0;color:var(--ss-text);}.ss-card li{color:var(--ss-text);}.ss-buttons{margin-top:8px;display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;}.ss-buttons button{border:1px solid var(--ss-border);background:var(--ss-button);color:var(--ss-button-text);padding:8px 14px;border-radius:4px;cursor:pointer;font-size:13px;}</style><div class="ss-modal" role="alertdialog" aria-modal="true" aria-label="' + escapeText(label) + '"><div class="ss-card"><h2>' + escapeText(label) + '</h2><div class="ss-rating">Rating <strong>' + rating + '/5</strong></div>' + (summary ? '<p style="color:var(--ss-text);margin:4px 0">' + escapeText(summary) + '</p>' : '') + (reasonsHtml ? '<ul>' + reasonsHtml + '</ul>' : '') + '<div class="ss-buttons">' + buttons + '</div></div></div>';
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
    NS.theme.apply(host, theme);
    var shadow = host.attachShadow({ mode: 'closed' });
    var rating = result.rating || 1;
    NS.theme.applyRating(host, theme, rating);
    var summary = result.summary || '';
    var buttons = '<button id="ss-ok">' + NS.i18n.safeButton + '</button>';
    shadow.innerHTML = '<style>@import url("https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap");.ss-backdrop{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;padding:16px;animation:ss-fade .25s ease-out;}.ss-card{max-width:400px;width:100%;padding:28px 24px;border-radius:18px;box-shadow:0 12px 40px rgba(31,122,90,.18),0 2px 8px rgba(0,0,0,.06);background:var(--ss-bg);color:var(--ss-text);border:2px solid var(--ss-safe);zoom:var(--ss-scale);max-height:80vh;overflow:auto;display:flex;flex-direction:column;gap:12px;align-items:center;text-align:center;font-family:"Inter",system-ui,-apple-system,sans-serif;animation:ss-pop .3s cubic-bezier(.2,.8,.2,1);}.ss-icon{width:56px;height:56px;border-radius:50%;background:var(--ss-button);display:flex;align-items:center;justify-content:center;font-size:28px;color:var(--ss-banner-text);box-shadow:0 6px 16px rgba(86,197,150,.35);}.ss-card h2{margin:6px 0 0;font-size:20px;font-weight:700;color:var(--ss-text);}.ss-rating{font-size:14px;font-weight:500;color:var(--ss-muted);}.ss-card p{margin:4px 0;color:var(--ss-text);font-size:14px;line-height:1.5;}.ss-buttons{margin-top:8px;display:flex;gap:10px;justify-content:center;flex-wrap:wrap;width:100%;}.ss-buttons button{border:none;border-radius:12px;padding:11px 20px;font-size:14px;font-weight:600;cursor:pointer;transition:transform .15s ease,box-shadow .15s ease,background .15s ease;}.ss-ok{background:var(--ss-accent);color:var(--ss-accent-text);box-shadow:0 4px 12px rgba(86,197,150,.35);}.ss-ok:hover{transform:translateY(-1px);box-shadow:0 6px 16px rgba(86,197,150,.45);}.ss-ok:active{transform:translateY(0);}.ss-modal{background:color-mix(in srgb,var(--ss-backdrop) 35%,transparent);backdrop-filter:blur(2px);}@keyframes ss-fade{from{opacity:0;}to{opacity:1;}}@keyframes ss-pop{from{opacity:0;transform:scale(.92) translateY(8px);}to{opacity:1;transform:scale(1) translateY(0);}}@media (max-width:420px){.ss-card{padding:22px 18px;}.ss-card h2{font-size:18px;}}</style><div class="ss-modal ss-backdrop" role="alertdialog" aria-modal="true" aria-label="' + escapeText(C.RATING_LABELS[1]) + '"><div class="ss-card"><div class="ss-icon">🛡️</div><h2>' + escapeText(C.RATING_LABELS[1]) + '</h2><div class="ss-rating">Rating <strong>' + rating + '/5</strong></div>' + (summary ? '<p>' + escapeText(summary) + '</p>' : '') + '<div class="ss-buttons"><button id="ss-ok" class="ss-ok">Got it!</button></div></div></div>';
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
    NS.theme.apply(host, theme);
    var shadow = host.attachShadow({ mode: 'closed' });
    shadow.innerHTML = '<style>.ss-card{max-width:420px;margin:auto;padding:20px;border:1px solid var(--ss-border);border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,0.15);background:var(--ss-bg);color:var(--ss-text);zoom:var(--ss-scale);max-height:80vh;overflow:auto;display:flex;flex-direction:column;gap:10px;}.ss-card h2{margin:0 0 8px;font-size:18px;color:var(--ss-text);}.ss-card p{margin:4px 0;color:var(--ss-text);}.ss-buttons{margin-top:8px;display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;}.ss-buttons button{border:1px solid var(--ss-border);background:var(--ss-button);color:var(--ss-button-text);padding:8px 14px;border-radius:4px;cursor:pointer;font-size:13px;}</style><div class="ss-modal" role="alertdialog" aria-modal="true"><div class="ss-card"><h2>' + NS.i18n.apiKeyMissingTitle + '</h2><p>' + NS.i18n.apiKeyMissingBody + '</p><div class="ss-buttons"><button id="ss-continue">' + NS.i18n.continueButton + '</button></div></div></div>';
    (document.documentElement || document).appendChild(host);
    modalHost = host;
    var btnContinue = shadow.querySelector('#ss-continue');
    if (btnContinue) btnContinue.addEventListener('click', function () { removeNode(modalHost); modalHost = null; });
  }

  function main() {
    NS.theme.load().then(function (loaded) { theme = loaded; start(); });
  }

  function start() {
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
          browser.runtime.sendMessage({ type: M.WAS_SHOWN, url: location.href }).then(function (shown) {
          if (shown === true) return;
          fetchCss().then(function (css) {
            showShield(css);
            whenLoaded().then(function () {
            var facts = collectPageData();
            browser.runtime.sendMessage({ type: M.SCAN_PAGE_WITH_AI, url: location.href, pageFacts: { domFacts: { links: facts.links, text: facts.text }, html: facts.html } }).then(function (result) {
              removeShield();
              var position = 'top-center';
              if (result && result.rating >= 2) showModal(result, position);
              else if (result && result.rating === 1) showSafeModal(result);
              if (modalHost) browser.runtime.sendMessage({ type: M.MARK_SHOWN, url: location.href });
            }).catch(function (e) {
              removeShield();
            });
            });
          });
          });
        });
      });
    });
  }

  main();
})();
