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
    var n = Math.min(anchors.length, 50);
    for (var i = 0; i < n; i++) {
      var a = anchors[i];
      var href = a.href;
      if (!href) continue;
      links.push({ text: (a.textContent || '').trim().slice(0, 200), url: href });
    }
    var text = '';
    try { text = (document.body ? document.body.innerText : '').slice(0, 4000); } catch (e) {}
    var title = '';
    try {
      var t = document.querySelector('title');
      if (t) title = t.textContent.trim();
    } catch {}
    return {
      url: location.href, https: location.protocol === 'https:',
      title: title, links: links, text: text,
    };
  }

  // The script starts before the page has any content. Read it once it has fully loaded, but give
  // slow images and ads at most 1.5s after the page itself is there.
  function whenLoaded() {
    return new Promise(function (resolve) {
      if (document.readyState === 'complete') { resolve(); return; }
      var timer = null;
      var done = function () { clearTimeout(timer); clearTimeout(cap); resolve(); };
      var cap = setTimeout(done, 8000);
      var parsed = function () { timer = setTimeout(done, 1500); };
      window.addEventListener('load', done, { once: true });
      if (document.readyState === 'interactive') parsed();
      else document.addEventListener('DOMContentLoaded', parsed, { once: true });
    });
  }

  function escapeText(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  // Icon for each safety level, 1 (safe) to 5 (likely harmful).
  var RATING_ICONS = ['\u{1F6E1}\uFE0F', '\u{1F50D}', '\u26A0\uFE0F', '\u{1F6A8}', '\u26D4'];

  var POPUP_CSS = '.ss-backdrop{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;padding:16px;background:color-mix(in srgb,var(--ss-backdrop) 35%,transparent);backdrop-filter:blur(2px);animation:ss-fade .25s ease-out;}' +
    '.ss-card{box-sizing:border-box;max-width:400px;width:100%;max-height:calc(90vh / var(--ss-scale));overflow:auto;zoom:var(--ss-scale);padding:28px 24px;border-radius:18px;box-shadow:0 12px 40px rgba(0,0,0,.22),0 2px 8px rgba(0,0,0,.08);background:var(--ss-bg);color:var(--ss-text);display:flex;flex-direction:column;gap:12px;align-items:center;text-align:center;font-family:"Inter",system-ui,-apple-system,sans-serif;animation:ss-pop .3s cubic-bezier(.2,.8,.2,1);}' +
    '.ss-icon{flex:none;width:56px;height:56px;border-radius:50%;background:var(--ss-button);color:var(--ss-button-text);display:flex;align-items:center;justify-content:center;font-size:28px;box-shadow:0 6px 16px rgba(0,0,0,.18);}' +
    '.ss-card h2{margin:6px 0 0;font-size:20px;line-height:1.35;font-weight:700;}' +
    '.ss-rating{font-size:14px;font-weight:500;}' +
    '.ss-card p{margin:4px 0;font-size:14px;line-height:1.5;}' +
    '.ss-card ul{margin:0;padding-left:20px;align-self:stretch;text-align:left;font-size:14px;line-height:1.6;}' +
    '.ss-buttons{margin-top:8px;display:flex;gap:10px;justify-content:center;flex-wrap:wrap;width:100%;}' +
    '.ss-buttons button{border:none;border-radius:12px;padding:11px 20px;font:600 14px "Inter",system-ui,sans-serif;cursor:pointer;background:var(--ss-button);color:var(--ss-button-text);box-shadow:0 4px 12px rgba(0,0,0,.15);transition:transform .15s ease;}' +
    '.ss-buttons button.ss-primary{background:var(--ss-accent);color:var(--ss-accent-text);}' +
    '.ss-buttons button:hover{transform:translateY(-1px);}' +
    '@keyframes ss-fade{from{opacity:0;}to{opacity:1;}}@keyframes ss-pop{from{opacity:0;transform:scale(.92) translateY(8px);}to{opacity:1;transform:scale(1) translateY(0);}}' +
    '@media (max-width:420px){.ss-card{padding:22px 18px;}.ss-card h2{font-size:18px;}}';

  // Every popup is this card in the middle of the screen: icon, bold heading, body, buttons.
  // A rating paints the card in that rating's color.
  function openCard(rating, icon, heading, bodyHtml, buttonsHtml) {
    var host = document.createElement('div');
    host.id = 'scamshield-modal';
    host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;margin:0;padding:0;border:none;';
    NS.theme.apply(host, theme);
    if (rating) NS.theme.applyRating(host, theme, rating);
    var shadow = host.attachShadow({ mode: 'closed' });
    shadow.innerHTML = '<style>' + POPUP_CSS + '</style><div class="ss-backdrop" role="alertdialog" aria-modal="true" aria-label="' + escapeText(heading) + '"><div class="ss-card"><div class="ss-icon" aria-hidden="true">' + icon + '</div><h2>' + escapeText(heading) + '</h2>' + bodyHtml + '<div class="ss-buttons">' + buttonsHtml + '</div></div></div>';
    (document.documentElement || document).appendChild(host);
    modalHost = host;
    return shadow;
  }

  function closeModal() { removeNode(modalHost); modalHost = null; }

  function showResultModal(result) {
    if (modalHost) return;
    var rating = Math.min(5, Math.max(1, result.rating || 1));
    var safe = rating === 1;
    var reasons = (result.reasons || []).map(function (r) { return '<li>' + escapeText(r) + '</li>'; }).join('');
    var body = '<div class="ss-rating">Rating <strong>' + rating + '/5</strong></div>' +
      (result.summary ? '<p>' + escapeText(result.summary) + '</p>' : '') +
      (reasons ? '<ul>' + reasons + '</ul>' : '');
    var buttons = (safe ? '<button id="ss-continue" class="ss-primary">Got it!</button>'
      : '<button id="ss-continue">' + NS.i18n.continueButton + '</button>') + '<button id="ss-skip">' + NS.i18n.skipButton + '</button>';
    var shadow = openCard(rating, RATING_ICONS[rating - 1], C.RATING_LABELS[rating], body, buttons);
    shadow.querySelector('#ss-continue').addEventListener('click', closeModal);
    var skip = shadow.querySelector('#ss-skip');
    if (skip) skip.addEventListener('click', function () {
      browser.runtime.sendMessage({ type: M.SKIP_DOMAIN, domain: result.domain }).then(closeModal);
    });
    modalHost.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeModal(); });
  }

  function showNoApiKeyModal() {
    if (modalHost) return;
    var shadow = openCard(0, '\u{1F511}', NS.i18n.apiKeyMissingTitle, '<p>' + NS.i18n.apiKeyMissingBody + '</p>',
      '<button id="ss-continue" class="ss-primary">' + NS.i18n.continueButton + '</button>');
    shadow.querySelector('#ss-continue').addEventListener('click', closeModal);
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
            browser.runtime.sendMessage({ type: M.SCAN_PAGE_WITH_AI, url: location.href, pageFacts: { domFacts: { links: facts.links, text: facts.text }, title: facts.title } }).then(function (result) {
              removeShield();
              if (result && result.rating) showResultModal(result);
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
