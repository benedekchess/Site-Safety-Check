globalThis.ScamShield = globalThis.ScamShield || {};
(function (NS) {
  'use strict';
  const KEYS = {
    visitCounts: 'visitCounts',
    skipDomains: 'skipDomains',
    settings: 'settings',
    rdapCache: 'rdapCache',
    lastResult: 'lastResult',
    apiKey: 'apiKey',
    apiProvider: 'apiProvider',
    aiModel: 'aiModel',
    aiScanEnabled: 'aiScanEnabled',
    position: 'position',
  };
  function browserStorage() {
    return (globalThis.browser && globalThis.browser.storage && globalThis.browser.storage.local) || null;
  }
  async function localGet(key) {
    const store = browserStorage();
    if (!store) return {};
    try { return await store.get(key); } catch { return {}; }
  }
  async function localSet(key, value) {
    const store = browserStorage();
    if (!store) return;
    try { await store.set({ [key]: value }); } catch { /* fail open */ }
  }
  async function getSettings() {
    const data = await localGet(KEYS.settings);
    const s = data[KEYS.settings];
    return { domainAgeEnabled: s && s.domainAgeEnabled === true };
  }
  async function setSettings(patch) {
    const current = await getSettings();
    await localSet(KEYS.settings, Object.assign({}, current, patch));
    return Object.assign({}, current, patch);
  }
  async function getVisitCounts() {
    const data = await localGet(KEYS.visitCounts);
    return data[KEYS.visitCounts] || {};
  }
  async function incrementVisit(domain) {
    const counts = await getVisitCounts();
    const next = Object.assign({}, counts);
    next[domain] = (next[domain] || 0) + 1;
    await localSet(KEYS.visitCounts, next);
    return next[domain];
  }
  async function getVisitCount(domain) {
    const counts = await getVisitCounts();
    return counts[domain] || 0;
  }
  async function getSkipDomains() {
    const data = await localGet(KEYS.skipDomains);
    return data[KEYS.skipDomains] || {};
  }
  async function isSkipped(domain) {
    const map = await getSkipDomains();
    return Boolean(map[domain]);
  }
  async function addSkip(domain) {
    const map = await getSkipDomains();
    const next = Object.assign({}, map);
    next[domain] = true;
    await localSet(KEYS.skipDomains, next);
    return { ok: true };
  }
  async function removeSkip(domain) {
    const map = await getSkipDomains();
    const next = Object.assign({}, map);
    delete next[domain];
    await localSet(KEYS.skipDomains, next);
    return { ok: true };
  }
  async function listSkipDomains() {
    const map = await getSkipDomains();
    return { domains: Object.keys(map) };
  }
  async function resetVisits() {
    await localSet(KEYS.visitCounts, {});
    return { ok: true };
  }
  async function getLastResult() {
    const data = await localGet(KEYS.lastResult);
    return data[KEYS.lastResult] || null;
  }
  async function setLastResult(result) {
    await localSet(KEYS.lastResult, result);
    return { ok: true };
  }
  async function getRdapCache() {
    const data = await localGet(KEYS.rdapCache);
    return data[KEYS.rdapCache] || {};
  }
  async function setRdapCacheEntry(domain, entry) {
    const cache = await getRdapCache();
    const next = Object.assign({}, cache);
    next[domain] = entry;
    await localSet(KEYS.rdapCache, next);
    return { ok: true };
  }
  async function getApiKey() {
    const data = await localGet(KEYS.apiKey);
    return data[KEYS.apiKey] || null;
  }
  async function setApiKey(key) {
    await localSet(KEYS.apiKey, key || null);
    return { ok: true };
  }
  async function getApiProvider() {
    const data = await localGet(KEYS.apiProvider);
    return data[KEYS.apiProvider] || null;
  }
  async function setApiProvider(provider) {
    await localSet(KEYS.apiProvider, provider || null);
    return { ok: true };
  }
  async function getAiModel() {
    const data = await localGet(KEYS.aiModel);
    return data[KEYS.aiModel] || null;
  }
  async function setAiModel(model) {
    await localSet(KEYS.aiModel, model || null);
    return { ok: true };
  }
  async function getAiScanEnabled() {
    const data = await localGet(KEYS.aiScanEnabled);
    const v = data[KEYS.aiScanEnabled];
    return v !== undefined ? Boolean(v) : false;
  }
  async function setAiScanEnabled(enabled) {
    await localSet(KEYS.aiScanEnabled, Boolean(enabled));
    return { ok: true };
  }
  async function getPosition() {
    const data = await localGet(KEYS.position);
    const v = data[KEYS.position];
    return v || 'top-left';
  }
  async function setPosition(position) {
    await localSet(KEYS.position, position || 'top-left');
    return { ok: true };
  }
  async function getAiSettings() {
    const [key, provider, model, enabled, position] = await Promise.all([
      getApiKey(), getApiProvider(), getAiModel(), getAiScanEnabled(), getPosition(),
    ]);
    return { apiKey: key, apiProvider: provider, aiModel: model, aiScanEnabled: enabled, position: position };
  }
  NS.storage = {
    KEYS, localGet, localSet, getSettings, setSettings, getVisitCounts, incrementVisit,
    getVisitCount, getSkipDomains, isSkipped, addSkip, removeSkip, listSkipDomains,
    resetVisits, getLastResult, setLastResult, getRdapCache, setRdapCacheEntry,
    getApiKey, setApiKey, getApiProvider, setApiProvider, getAiModel, setAiModel,
    getAiScanEnabled, setAiScanEnabled, getPosition, setPosition, getAiSettings,
};
})(globalThis.ScamShield = globalThis.ScamShield || {});
