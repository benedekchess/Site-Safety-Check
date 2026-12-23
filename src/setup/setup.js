(function () {
  'use strict';
  var browser = globalThis.browser;
  var root = document.getElementById('ss-root');
  var statusEl = document.getElementById('ss-status');
  var keySection = document.getElementById('ss-key-section');
  var keyDesc = document.getElementById('ss-key-desc');
  var keyInput = document.getElementById('ss-api-key');
  var keyStatus = document.getElementById('ss-key-status');
  var enableToggle = document.getElementById('ss-enable');
  var saveBtn = document.getElementById('ss-save');
  var testBtn = document.getElementById('ss-test');
  var removeBtn = document.getElementById('ss-remove');

  var PROVIDERS = [
    {
      id: 'groq',
      name: 'Groq',
      note: 'Fast inference, free tier available',
      keyUrl: 'https://console.groq.com/keys',
      defaultModel: 'llama-3.3-70b-versatile',
    },
    {
      id: 'google',
      name: 'Google Gemini',
      note: 'Free tier available',
      keyUrl: 'https://aistudio.google.com/apikey',
      defaultModel: 'gemini-1.5-flash',
    },
    {
      id: 'openai',
      name: 'OpenAI',
      note: 'Has free credits at times; otherwise paid',
      keyUrl: 'https://platform.openai.com/api-keys',
      defaultModel: 'gpt-4o-mini',
    },
  ];

  function escapeText(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function showStatus(msg, kind) {
    statusEl.textContent = msg;
    statusEl.className = 'status show ' + (kind || 'info');
  }

  function clearStatus() {
    statusEl.textContent = '';
    statusEl.className = 'status';
  }

  function renderProviderList(selectedId) {
    var list = document.getElementById('ss-provider-list');
    list.innerHTML = PROVIDERS.map(function (p) {
      return '<div class="provider-item" data-provider="' + p.id + '" role="button" tabindex="0" aria-label="Select ' + escapeText(p.name) + '">' +
        '<div><div class="provider-name">' + escapeText(p.name) + '</div><div class="provider-note">' + escapeText(p.note) + '</div></div>' +
        '<span class="provider-badge">Free API key</span></div>';
    }).join('');
    if (selectedId) {
      var sel = list.querySelector('[data-provider="' + selectedId + '"]');
      if (sel) sel.classList.add('selected');
    }
    list.querySelectorAll('.provider-item').forEach(function (item) {
      item.addEventListener('click', function () { selectProvider(item.getAttribute('data-provider')); });
      item.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectProvider(item.getAttribute('data-provider')); } });
    });
  }

  function selectProvider(id) {
    document.getElementById('ss-provider-list').querySelectorAll('.provider-item').forEach(function (el) {
      el.classList.toggle('selected', el.getAttribute('data-provider') === id);
    });
    keySection.style.display = 'block';
    var prov = PROVIDERS.find(function (p) { return p.id === id; });
    if (prov) keyDesc.textContent = 'Create a key at ' + prov.keyUrl + ' (free tier), then paste it below.';
    keyStatus.textContent = '';
    keyStatus.className = 'key-status';
  }

  async function loadSettings() {
    try {
      var s = await browser.runtime.sendMessage({ type: 'GET_AI_SETTINGS' });
      return s || {};
    } catch (e) { return {}; }
  }

  async function saveKey(key, provider, model, enabled) {
    try {
      await browser.runtime.sendMessage({ type: 'SET_API_KEY', key: key || null });
      await browser.runtime.sendMessage({ type: 'SET_API_PROVIDER', provider: provider || null });
      await browser.runtime.sendMessage({ type: 'SET_AI_MODEL', model: model || null });
      await browser.runtime.sendMessage({ type: 'SET_AI_SCAN_ENABLED', enabled: !!enabled });
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  }

  async function testKey(key, provider, model) {
    try {
      var res = await browser.runtime.sendMessage({ type: 'TEST_API_KEY', key: key, provider: provider, model: model || undefined });
      return res;
    } catch (e) {
      return { ok: false, error: e.message };
    }
  }

  async function loadAndRender() {
    var s = await loadSettings();
    renderProviderList(s.apiProvider || 'groq');
    if (s.apiKey || s.apiProvider) {
      keySection.style.display = 'block';
      keyStatus.textContent = 'API key is set.';
      keyStatus.className = 'key-status ok';
      keyInput.value = '';
      if (s.aiScanEnabled) enableToggle.checked = true;
      if (s.apiProvider) {
        var prov = PROVIDERS.find(function (p) { return p.id === s.apiProvider; });
        if (prov) keyDesc.textContent = 'Current provider: ' + prov.name + '. Select a different provider above to change.';
      }
      if (s.apiKey) saveBtn.textContent = 'Save & enable';
    } else {
      keySection.style.display = 'none';
      showStatus('No API key yet. Choose a provider above to start AI scanning.', 'info');
    }
  }

  saveBtn.addEventListener('click', async function () {
    var id = document.querySelector('#ss-provider-list .provider-item.selected');
    if (!id) { showStatus('Choose a provider first.', 'err'); return; }
    var provider = id.getAttribute('data-provider');
    var prov = PROVIDERS.find(function (p) { return p.id === provider; });
    var raw = keyInput.value.trim();
    if (!raw) { keyStatus.textContent = 'Paste an API key first.'; keyStatus.className = 'key-status err'; return; }
    keyStatus.textContent = 'Saving\u2026';
    keyStatus.className = 'key-status';
    var res = await saveKey(raw, provider, prov ? prov.defaultModel : undefined, enableToggle.checked);
    if (res.ok) {
      keyStatus.textContent = 'API key saved and scanning enabled.';
      keyStatus.className = 'key-status ok';
      showStatus('API key saved. AI scanning is now enabled.', 'ok');
      keyInput.value = '';
    } else {
      keyStatus.textContent = 'Save failed: ' + (res.error || 'unknown');
      keyStatus.className = 'key-status err';
      showStatus('Save failed: ' + (res.error || 'unknown'), 'err');
    }
  });

  testBtn.addEventListener('click', async function () {
    var id = document.querySelector('#ss-provider-list .provider-item.selected');
    if (!id) { showStatus('Choose a provider first.', 'err'); return; }
    var provider = id.getAttribute('data-provider');
    var prov = PROVIDERS.find(function (p) { return p.id === provider; });
    var raw = keyInput.value.trim();
    if (!raw) { keyStatus.textContent = 'Paste an API key first.'; keyStatus.className = 'key-status err'; return; }
    keyStatus.textContent = 'Testing\u2026';
    keyStatus.className = 'key-status';
    var res = await testKey(raw, provider, prov ? prov.defaultModel : undefined);
    if (res.ok) {
      keyStatus.textContent = 'API key works.';
      keyStatus.className = 'key-status ok';
      showStatus('API key works. You can save it now.', 'ok');
    } else {
      keyStatus.textContent = 'Test failed: ' + (res.error || 'unknown');
      keyStatus.className = 'key-status err';
      showStatus('Test failed: ' + (res.error || 'unknown'), 'err');
    }
  });

  removeBtn.addEventListener('click', async function () {
    var res = await saveKey(null, null, null, false);
    if (res.ok) {
      keyStatus.textContent = 'API key removed.';
      keyStatus.className = 'key-status ok';
      showStatus('API key removed. AI scanning disabled.', 'info');
      keyInput.value = '';
      enableToggle.checked = false;
      await loadAndRender();
    } else {
      keyStatus.textContent = 'Remove failed: ' + (res.error || 'unknown');
      keyStatus.className = 'key-status err';
    }
  });

  enableToggle.addEventListener('change', async function () {
    var id = document.querySelector('#ss-provider-list .provider-item.selected');
    if (!id) return;
    var provider = id.getAttribute('data-provider');
    var prov = PROVIDERS.find(function (p) { return p.id === provider; });
    var res = await saveKey(keyInput.value.trim() || null, provider, prov ? prov.defaultModel : undefined, enableToggle.checked);
    if (res.ok) {
      keyStatus.textContent = enableToggle.checked ? 'Scanning enabled.' : 'Scanning disabled.';
      keyStatus.className = 'key-status ' + (enableToggle.checked ? 'ok' : 'err');
    } else {
      keyStatus.textContent = 'Failed: ' + (res.error || 'unknown');
      keyStatus.className = 'key-status err';
    }
  });

  renderProviderList('groq');
  loadAndRender();
})();
