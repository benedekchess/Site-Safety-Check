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

  function providerOptions(selected) {
    var opts = [
      { value: 'groq', label: 'Groq' },
      { value: 'google', label: 'Google' },
      { value: 'openai', label: 'OpenAI' },
    ];
    return opts.map(function (o) {
      return '<option value="' + o.value + '" ' + (o.value === selected ? 'selected' : '') + '>' + o.label + '</option>';
    }).join('');
  }

  async function loadSettings() {
    var d = await browser.storage.local.get('settings');
    return (d && d.settings) || {};
  }
  async function loadAiSettings() {
    return await browser.runtime.sendMessage({ type: 'GET_AI_SETTINGS' }) || {};
  }
  async function loadSkipDomains() {
    var d = await browser.storage.local.get('skipDomains');
    return (d && d.skipDomains) || {};
  }
  async function loadLastResult() {
    var d = await browser.storage.local.get('lastResult');
    return (d && d.lastResult) || null;
  }

  function renderApiKeySection(ai) {
    var key = ai.apiKey || '';
    var masked = key ? '••••••••' : '';
    var provider = ai.apiProvider || 'groq';
    var model = ai.aiModel || '';
    var enabled = ai.aiScanEnabled !== false;
    var parts = [];
    parts.push('<div class="section"><h3 style="margin:0 0 6px;font-size:14px">AI API Key</h3>');
    if (!key) {
      parts.push('<div style="font-size:12px;color:#666;margin-bottom:6px">No API key configured. Set up AI scanning to start scanning websites.</div>');
      parts.push('<div style="margin-top:4px"><button id="ss-open-setup" class="primary">Open setup window</button></div>');
    } else {
      parts.push('<label style="display:block;font-size:12px;margin-bottom:2px">API key</label>');
      parts.push('<input type="password" id="ss-api-key" placeholder="sk-…" style="width:100%;padding:6px;font-size:12px;border:1px solid #ccc;border-radius:4px;" value="' + masked + '" readonly>');
      parts.push('<div style="font-size:11px;color:#666;margin-top:4px">Key is set.</div>');
      parts.push('<label style="display:block;font-size:12px;margin-top:8px;margin-bottom:2px">Provider</label>');
      parts.push('<select id="ss-provider" style="width:100%;padding:6px;font-size:12px;border:1px solid #ccc;border-radius:4px;">' + providerOptions(provider) + '</select>');
      parts.push('<label style="display:block;font-size:12px;margin-top:8px;margin-bottom:2px">Model</label>');
      parts.push('<input type="text" id="ss-model" placeholder="default model" style="width:100%;padding:6px;font-size:12px;border:1px solid #ccc;border-radius:4px;" value="' + escapeText(model) + '">');
      parts.push('<label style="display:block;font-size:12px;margin-top:8px;margin-bottom:2px"><input type="checkbox" id="ss-ai-enabled" ' + (enabled ? 'checked' : '') + '> Enable AI scanning</label>');
      parts.push('<div style="font-size:11px;color:#666;margin-top:2px">Send page content to your AI provider for safety analysis.</div>');
      parts.push('<div style="margin-top:8px"><button id="ss-set-key" class="primary">Set API key</button> <button id="ss-test-key">Test key</button> <button id="ss-remove-key" class="danger">Remove key</button></div>');
      parts.push('<div id="ss-key-status" style="font-size:11px;margin-top:4px"></div>');
      parts.push('<div style="margin-top:8px"><button id="ss-open-setup">Open setup window</button></div>');
    }
    parts.push('</div>');
    return parts.join('');
  }

  function renderDomainAge(settings) {
    var checked = Boolean(settings.domainAgeEnabled);
    return '<div class="section"><label style="display:flex;align-items:center;gap:8px;"><input type="checkbox" id="ss-domain-age" ' + (checked ? 'checked' : '') + '> Check domain age</label><div class="desc">Sends the domain name to the registry RDAP server to check its age.</div></div>';
  }

  async function render() {
    var settings = await loadSettings();
    var ai = await loadAiSettings();
    var skips = await loadSkipDomains();
    var result = await loadLastResult();
    var parts = [];
    parts.push('<h2>Site Safety Check</h2>');
    parts.push(renderApiKeySection(ai));
    if (result) {
      var rating = result.rating || 1;
      parts.push('<div class="section"><div style="font-size:13px">Latest scan for <strong>' + escapeText(result.domain) + '</strong></div><span class="badge ' + badgeClass(rating) + '">' + escapeText(result.label) + ' (' + rating + '/5)</span>');
      if (result.aiResult && result.aiResult.summary) parts.push('<div style="margin-top:4px;font-size:12px">' + escapeText(result.aiResult.summary) + '</div>');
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

    var setKeyBtn = document.getElementById('ss-set-key');
    var keyInput = document.getElementById('ss-api-key');
    var providerSelect = document.getElementById('ss-provider');
    var modelInput = document.getElementById('ss-model');
    var enabledToggle = document.getElementById('ss-ai-enabled');
    var keyStatus = document.getElementById('ss-key-status');
    var testKeyBtn = document.getElementById('ss-test-key');
    var removeKeyBtn = document.getElementById('ss-remove-key');

    if (setKeyBtn) setKeyBtn.addEventListener('click', function () {
      var raw = keyInput.value.trim();
      if (!raw || raw === '••••••••') { keyStatus.textContent = 'Enter a key first.'; keyStatus.style.color = '#b00020'; return; }
      send('SET_API_KEY', { key: raw }).then(function () {
        send('SET_API_PROVIDER', { provider: providerSelect.value });
        send('SET_AI_MODEL', { model: modelInput.value.trim() || undefined });
        send('SET_AI_SCAN_ENABLED', { enabled: enabledToggle.checked });
        keyStatus.textContent = 'API key saved.';
        keyStatus.style.color = '#2e7d32';
        keyInput.value = '••••••••';
      }).catch(function (e) {
        keyStatus.textContent = 'Save failed: ' + e.message;
        keyStatus.style.color = '#b00020';
      });
    });
    if (testKeyBtn) testKeyBtn.addEventListener('click', function () {
      var raw = keyInput.value.trim();
      if (!raw || raw === '••••••••') { keyStatus.textContent = 'Enter a key first.'; keyStatus.style.color = '#b00020'; return; }
      keyStatus.textContent = 'Testing…';
      keyStatus.style.color = '#666';
      send('TEST_API_KEY', { key: raw, provider: providerSelect.value, model: modelInput.value.trim() || undefined }).then(function (res) {
        if (res.ok) { keyStatus.textContent = 'API key works.'; keyStatus.style.color = '#2e7d32'; }
        else { keyStatus.textContent = 'Test failed: ' + (res.error || 'unknown'); keyStatus.style.color = '#b00020'; }
      }).catch(function (e) {
        keyStatus.textContent = 'Test failed: ' + e.message;
        keyStatus.style.color = '#b00020';
      });
    });
    if (removeKeyBtn) removeKeyBtn.addEventListener('click', function () {
      send('SET_API_KEY', { key: null }).then(function () {
        keyStatus.textContent = 'API key removed.';
        keyStatus.style.color = '#2e7d32';
        keyInput.value = '';
      }).catch(function (e) {
        keyStatus.textContent = 'Remove failed: ' + e.message;
        keyStatus.style.color = '#b00020';
      });
    });

    var openSetupBtn = document.getElementById('ss-open-setup');
    if (openSetupBtn) openSetupBtn.addEventListener('click', function () {
      send('OPEN_SETUP');
    });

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
