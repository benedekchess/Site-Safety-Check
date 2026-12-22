globalThis.ScamShield = globalThis.ScamShield || {};
(function (NS) {
  'use strict';
  const C = NS.constants || {};
  const COMPLAINT_RATE_WARN = C.COMPLAINT_RATE_WARN != null ? C.COMPLAINT_RATE_WARN : 0.25;
  const COMPLAINT_RATE_MEDIUM = C.COMPLAINT_RATE_MEDIUM != null ? C.COMPLAINT_RATE_MEDIUM : 0.10;
  const TARGET_ONE_STAR = C.TARGET_ONE_STAR != null ? C.TARGET_ONE_STAR : 20;
  const TARGET_TWO_STAR = C.TARGET_TWO_STAR != null ? C.TARGET_TWO_STAR : 20;
  const NON_DELIVERY = [
    'never arrived','did not arrive','not delivered','never received','never showed up',
    'failed to arrive','delivery did not happen','not shipped','never shipped',
    'lost in transit','stuck in transit','no package','never came','order never',
    'did not turn up','missing package','package never',
  ];
  const MISMATCH = [
    'not as described','different from description','item was different','not what i ordered',
    'wrong item','fake','counterfeit','not genuine','did not match','different product',
    'not the brand','cheap knockoff','not authentic','looks nothing like','not as pictured',
    'size was wrong','color was wrong',
  ];
  function classifyReviewText(text) {
    const t = String(text || '').toLowerCase();
    const matchedPhrases = [];
    let nonDelivery = false;
    let mismatch = false;
    for (const p of NON_DELIVERY) {
      if (t.includes(p)) { nonDelivery = true; matchedPhrases.push(p); }
    }
    for (const p of MISMATCH) {
      if (t.includes(p)) { mismatch = true; matchedPhrases.push(p); }
    }
    return { nonDelivery, mismatch, matchedPhrases };
  }
  function summarizeReviews(reviews) {
    const list = Array.isArray(reviews) ? reviews : [];
    let oneStar = 0;
    let twoStar = 0;
    let complaints = 0;
    const classified = [];
    for (const r of list) {
      const rating = Number(r && r.rating) || 0;
      const text = String((r && r.text) || '');
      const c = classifyReviewText(text);
      const entry = { rating, text, nonDelivery: c.nonDelivery, mismatch: c.mismatch, matchedPhrases: c.matchedPhrases.slice() };
      classified.push(entry);
      if (rating === 1) oneStar++;
      else if (rating === 2) twoStar++;
      if (rating <= 2 && (c.nonDelivery || c.mismatch)) complaints++;
    }
    const total = oneStar + twoStar;
    const complaintRate = total === 0 ? 0 : complaints / total;
    let trust = 'Unknown';
    if (total > 0) {
      if (complaintRate >= COMPLAINT_RATE_WARN) trust = 'Low';
      else if (complaintRate >= COMPLAINT_RATE_MEDIUM) trust = 'Medium';
      else trust = 'High';
    }
    const warning = total > 0 && complaintRate >= COMPLAINT_RATE_WARN;
    const summary = total === 0
      ? 'No product reviews were found on this page.'
      : 'Checked ' + oneStar + ' one-star and ' + twoStar + ' two-star reviews.';
    return { total, oneStar, twoStar, complaints, complaintRate, trust, warning, summary, reviews: classified };
  }
  async function fetchReviewSnippets(urls, budgetMs) {
    var out = [];
    var deadline = Date.now() + Math.max(0, budgetMs);
    var cap = TARGET_ONE_STAR + TARGET_TWO_STAR;
    for (var i = 0; i < urls.length && i < MAX_REVIEW_PAGES && out.length < cap && Date.now() < deadline; i++) {
      try {
        var controller = new AbortController();
        var to = setTimeout(function () { controller.abort(); }, Math.min(3000, deadline - Date.now()));
        var res = await fetch(urls[i], { credentials: 'same-origin', redirect: 'follow', signal: controller.signal });
        clearTimeout(to);
        if (!res.ok) continue;
        var html = await res.text();
        var snippets = NS.signals.extractReviewSnippets(html.slice(0, MAX_REVIEW_TEXT));
        for (var j = 0; j < snippets.length && out.length < cap; j++) out.push(snippets[j]);
      } catch { /* fail soft */ }
    }
    return out;
  }
  NS.review = { classifyReviewText, summarizeReviews, NON_DELIVERY, MISMATCH, TARGET_ONE_STAR, TARGET_TWO_STAR, fetchReviewSnippets };
})(globalThis.ScamShield = globalThis.ScamShield || {});
