globalThis.ScamShield = globalThis.ScamShield || {};
(function (NS) {
  'use strict';
  const MULTI_PART_SUFFIXES = new Set([
    'co.uk','org.uk','ac.uk','gov.uk','me.uk','ltd.uk','plc.uk','net.uk',
    'com.au','net.au','org.au','edu.au','gov.au','id.au','csiro.au',
    'co.nz','net.nz','org.nz','govt.nz','school.nz',
    'com.br','com.cn','com.tw','co.jp','ne.jp','or.jp','ac.jp','go.jp',
    'co.in','net.in','org.in','co.kr','re.kr','or.kr','pe.kr',
    'com.sg','com.my','com.ph','com.vn','com.hk','com.tr','com.mx',
    'com.ar','com.co','com.pe','com.ve','com.ua','com.pl','com.za','org.za',
    'com.eg','com.sa','com.qa','co.il','org.il','ac.il','gov.il',
    'com.et','com.pk','com.bd','com.lk','com.np','com.mm','com.kh','com.la',
  ]);
  function isHttpUrl(value) {
    try { const u = new URL(value); return u.protocol === 'http:' || u.protocol === 'https:'; } catch { return false; }
  }
  function isScannableUrl(value) {
    if (!isHttpUrl(value)) return false;
    try { const u = new URL(value); return !!u.hostname && u.hostname.length > 0; } catch { return false; }
  }
  function isIpHost(host) {
    return /^(?:(?:\d{1,3}\.){3}\d{1,3}|\[[0-9a-fA-F:]+\])$/.test(host);
  }
  function normalizeHost(hostname) { return String(hostname || '').toLowerCase().replace(/\.$/, ''); }
  function normalizeDomain(value) { return normalizeHost(value); }
  function getRegistrableDomain(value) {
    let host;
    try { host = new URL(value).hostname; } catch { host = String(value || ''); }
    host = normalizeHost(host);
    if (!host) return '';
    if (host === 'localhost' || host.startsWith('127.') || host === '0.0.0.0' || isIpHost(host)) return host;
    const labels = host.split('.');
    if (labels.length <= 2) return host;
    const two = labels.slice(-2).join('.');
    if (MULTI_PART_SUFFIXES.has(two)) return labels.length >= 3 ? labels.slice(-3).join('.') : host;
    return labels.slice(-2).join('.');
  }
  function firstLabel(host) { const reg = getRegistrableDomain(host); return reg ? reg.split('.')[0] : ''; }
  function looksRandomOrHyphenated(host) {
    host = normalizeHost(host);
    if (!host) return false;
    const labels = host.split('.');
    const sld = labels.length >= 2 ? labels[labels.length - 2] : labels[0];
    if (!sld) return false;
    if (/^\d+$/.test(sld)) return true;
    if (sld.length <= 2) return false;
    if (/[a-z]/i.test(sld) && /\d/.test(sld) && sld.length >= 6) return true;
    if (/^[a-f0-9]{10,}$/.test(sld)) return true;
    if (/-/.test(sld) && (/\d/.test(sld) || sld.length > 15)) return true;
    if (sld.length >= 12 && !/[aeiou]{2,}/i.test(sld)) return true;
    return false;
  }
  // Search engine home and results pages. Hosts and paths are matched exactly, so look-alike
  // domains and user-hosted pages such as sites.google.com are still scanned.
  const GOOGLE_HOST = /^(www\.)?google\.(com|co\.(uk|in|jp|nz|za|il)|com\.(au|br|mx|tr|ua)|at|be|bg|ca|ch|cz|de|dk|es|fi|fr|gr|hr|hu|ie|it|nl|no|pl|pt|ro|rs|ru|se|si|sk)$/;
  const SEARCH_ENGINES = [
    [GOOGLE_HOST, /^\/(search|webhp)?$/],
    [/^(www\.)?bing\.com$/, /^\/((images\/|videos\/|news\/)?search)?$/],
    [/^((www|html|lite)\.)?duckduckgo\.com$/, /^\/((html|lite)\/?)?$/],
    [/^search\.brave\.com$/, /^\/(search|images|videos|news)?$/],
    [/^(([a-z]{2}\.)?search\.yahoo\.com)$/, /^\/(search.*)?$/],
    [/^(www\.)?ecosia\.org$/, /^\/(search|images|videos|news)?$/],
    [/^(www\.)?startpage\.com$/, /^\/((sp|do)\/search)?$/],
    [/^(www\.)?qwant\.com$/, /^\/$/],
    [/^(www\.)?kagi\.com$/, /^\/search$/],
    [/^(www\.)?yandex\.(com|ru)$/, /^\/(search\/?)?$/],
    [/^(www\.)?baidu\.com$/, /^\/s?$/],
  ];
  function isSearchPage(value) {
    if (!isHttpUrl(value)) return false;
    const u = new URL(value);
    const host = normalizeHost(u.hostname);
    return SEARCH_ENGINES.some(([hosts, paths]) => hosts.test(host) && paths.test(u.pathname));
  }
  NS.domain = { isSearchPage, isHttpUrl, isScannableUrl, normalizeHost, normalizeDomain, getRegistrableDomain, firstLabel, looksRandomOrHyphenated, MULTI_PART_SUFFIXES };
})(globalThis.ScamShield = globalThis.ScamShield || {});
