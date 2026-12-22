globalThis.ScamShield = globalThis.ScamShield || {};
(function (NS) {
  'use strict';
  const D = NS.domain;
  const Sg = NS.signals;
  const Sc = NS.scoring;
  const C = NS.constants;
  function analyzePage({ url, html = '', domFacts = {}, blocklist, reviewSummary } = {}) {
    const domain = D.getRegistrableDomain(url) || '';
    const https = Sg.detectHttps(url);
    const block = Sg.detectBlocklist(domain, blocklist);
    const look = Sg.detectLookalike(domain);
    const random = D.looksRandomOrHyphenated(domain);
    const links = domFacts.links || [];
    const text = domFacts.text || html;
    const signals = {
      httpsMissing: !https,
      blocklist: block,
      lookalike: look.lookalike,
      randomOrHyphenated: random,
      countdown: Sg.detectCountdown(html, domFacts),
      fakeRedirect: Sg.detectFakeRedirectButtons(links, domain).count > 0,
      obstructiveScript: Sg.detectObstructiveScript(domFacts),
      pressure: Sg.detectPressureTactics(text),
      missingPolicies: Sg.detectMissingPolicies(links, text),
      largeDiscount: Sg.detectLargeDiscount(html, domFacts),
      youngDomain: false,
      reviewWarning: Boolean(reviewSummary && reviewSummary.warning),
    };
    const score = Sc.scoreSignals(signals);
    const productPage = Sg.detectProductPage(domFacts);
    const trust = (reviewSummary && reviewSummary.trust) || 'Unknown';
    return {
      domain, url, signals, score, productPage, trust,
      review: reviewSummary || null, lookalikeBrand: look.brand,
    };
  }
  NS.analyze = { analyzePage };
})(globalThis.ScamShield = globalThis.ScamShield || {});
