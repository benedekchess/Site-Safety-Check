(function () {
  'use strict';
  var browser = globalThis.browser;
  var root = document.getElementById('ss-root');

  function escapeText(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function badgeClass(rating) { return 'r' + Math.min(5, Math.max(1, rating || 1)); }
  function send(type, payload) {
    return browser.runtime.sendMessage(Object.assign({ type: type }, payload || {}));
  }
  function status(msg) {
    var el = document.getElementById('ss-status');
    if (!el) { el = document.createElement('div'); el.id = 'ss-status'; root.appendChild(el); }
    el.textContent = msg;
    setTimeout(function () { el.textContent = ''; }, 3000);
  }

  async function loadSettings() {
    var d = await browser.storage.local.get('settings');
    return (d && d.settings) || {};
  }
  async function loadSkipDomains() {
    var d = await browser.storage.local.get('skipDomains');
    return (d && d.skipDomains) || {};
  }
  async function loadLastResult() {
    var d = await browser.storage.local.get('lastResult');
    return (d && d.lastResult) || null;
  }

  function renderDomainAge(settings) {
    var checked = Boolean(settings.domainAgeEnabled);
    return '<div class="section"><label style="display:flex;align-items:center;gap:8px;"><input type="checkbox" id="ss-domain-age" ' + (checked ? 'checked' : '') + '> Check domain age</label><div class="desc">Sends the domain name to the registry RDAP server to check its age.</div></div>';
  }

  async function render() {
    var settings = await loadSettings();
    var skips = await loadSkipDomains();
    var result = await loadLastResult();
    var parts = [];
    parts.push('<h2>Site Safety Check</h2>');
    if (result) {
      var rating = result.rating || 1;
      parts.push('<div class="section"><div style="font-size:13px">Latest scan for <strong>' + escapeText(result.domain) + '</strong></div><span class="badge ' + badgeClass(rating) + '">' + escapeText(result.label) + ' (' + rating + '/5)</span>');
      if (result.trust) parts.push('<div style="margin-top:4px;font-size:12px"><strong>Trust:</strong> ' + escapeText(result.trust) + '</div>');
      if (result.reviewSummary) parts.push('<div style="margin-top:4px;font-size:12px">Checked ' + (result.reviewSummary.oneStar || 0) + ' one-star and ' + (result.reviewSummary.twoStar || 0) + ' two-star reviews.</div>');
      if (result.reasons && result.reasons.length) parts.push('<ul style="margin:6px 0 0;padding-left:16px;font-size:12px;text-align:left">' + result.reasons.map(function (r) { return '<li>' + escapeText(r) + '</li>'; }).join('') + '</ul>');
      parts.push('<div style="font-size:11px;color:#666;margin-top:6px">Scanned ' + escapeText(result.scannedAt || '') + '</div>');
      parts.push('</div>');
    } else {
      parts.push('<div class="section"><span class="empty">No scan result for this site yet.</span></div>');
    }
    parts.push(renderDomainAge(settings));
    parts.push('<div class="section"><button id="ss-reset" class="primary">Reset visit counts</button></div>');
    var domains = Object.keys(skips || {});
    if (domains.length) {
      parts.push('<div class="section"><div style="font-size:13px;margin-bottom:4px">Skipped domains</div><div class="skip-list">' + domains.map(function (d) {
        return '<div class="skip-row"><span>' + escapeText(d) + '</span><button class="skip-remove" data-d="' + escapeText(d) + '">Remove</button></div>';
      }).join('') + '</div></div>');
    }
    root.innerHTML = parts.join('');

    var toggle = document.getElementById('ss-domain-age');
    if (toggle) toggle.addEventListener('change', function () {
      var enabled = toggle.checked;
      send('SET_DOMAIN_AGE_ENABLED', { enabled: enabled }).then(function () {
        return browser.storage.local.get('settings');
      }).then(function (d) {
        var actual = (d && d.settings && d.settings.domainAgeEnabled) === true;
        toggle.checked = actual;
      }).catch(function () { toggle.checked = false; });
    });
    var resetBtn = document.getElementById('ss-reset');
    if (resetBtn) resetBtn.addEventListener('click', function () {
      send('RESET_VISITS').then(function () { status('Visit counts reset.'); });
    });
    document.querySelectorAll('.skip-remove').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var d = btn.getAttribute('data-d');
        send('UNSKIP_DOMAIN', { domain: d }).then(function () { render(); });
      });
    });
  }

  render();
})();
