(function () {
  'use strict';
  var browser = globalThis.browser;
  var NS = globalThis.ScamShield;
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
      if (review.warning) reviewHtml += '<p style="color:var(--ss-danger);margin:6px 0">A high share of reviews report non-delivery or items not as described.</p>';
      showSearch = Boolean(review.complaints > 0);
    }
    var buttons = '<button id="ss-continue">Continue to site</button><button id="ss-skip">Don\'t show again for this site</button>';
    if (showSearch) buttons += '<button id="ss-search">Search Google reviews</button>';
    var unsafe = rating >= 3;
    var bgColor = unsafe ? 'var(--ss-danger)' : 'var(--ss-safe)';
    var heading = unsafe ? 'This site is not safe. Proceed with caution!' : 'Suspicious website';
    root.innerHTML = '<div style="font-family:sans-serif;color:var(--ss-banner-text);display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;text-align:center;background:' + bgColor + ';"><div style="max-width:420px;width:100%;padding:20px;border:1px solid var(--ss-border);zoom:var(--ss-scale);border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,0.15);background:var(--ss-bg);color:var(--ss-text);"><h2 style="margin:0 0 12px;font-size:18px;color:' + bgColor + '">' + escapeText(heading) + '</h2><div style="font-size:15px;margin-bottom:8px">Rating <strong>' + rating + '/5</strong> — ' + escapeText(label) + '</div>' + (reasonsHtml ? '<ul style="margin:4px 0;padding-left:18px;text-align:left;">' + reasonsHtml + '</ul>' : '') + reviewHtml + '<div style="margin-top:14px;display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;"><button id="ss-continue" style="border:1px solid var(--ss-border);background:var(--ss-button);color:var(--ss-button-text);padding:8px 14px;border-radius:4px;cursor:pointer;font-size:13px">Continue to site</button><button id="ss-skip" style="border:1px solid var(--ss-border);background:var(--ss-button);color:var(--ss-button-text);padding:8px 14px;border-radius:4px;cursor:pointer;font-size:13px">Don\'t show again for this site</button>' + (showSearch ? '<button id="ss-search" style="border:1px solid var(--ss-accent);background:var(--ss-accent);color:var(--ss-accent-text);padding:8px 14px;border-radius:4px;cursor:pointer;font-size:13px">Search Google reviews</button>' : '') + '</div></div></div>';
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
  if (result && result.rating >= 2) NS.theme.load().then(function (theme) { NS.theme.apply(document.documentElement, theme); render(result); });
  else removeView();
})();
