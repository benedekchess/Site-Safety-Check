globalThis.ScamShield = globalThis.ScamShield || {};
(function (NS) {
  'use strict';
  const C = NS.constants || {};
  const SCORE = C.SCORE || {};
  const RATING_BANDS = C.RATING_BANDS || [];
  const RATING_LABELS = C.RATING_LABELS || {};
  const REASONS = C.REASONS || {};
  function ratingForPoints(points) {
    points = Number(points) || 0;
    for (const band of RATING_BANDS) {
      if (points >= band.min && points <= band.max) return band.rating;
    }
    return points >= 8 ? 5 : 1;
  }
  function labelForRating(rating) { return RATING_LABELS[rating] || RATING_LABELS[1] || 'Safe'; }
  function scoreSignals(signals) {
    const s = signals || {};
    let points = 0;
    const reasons = [];
    function add(key, reason) {
      if (!s[key]) return;
      points += Number(SCORE[key]) || 0;
      reasons.push(reason || REASONS[key] || key);
    }
    add('httpsMissing');
    add('blocklist');
    add('lookalike');
    add('randomOrHyphenated');
    add('countdown');
    add('fakeRedirect');
    add('obstructiveScript');
    add('pressure');
    add('missingPolicies');
    add('largeDiscount');
    add('youngDomain');
    add('reviewWarning');
    let rating = ratingForPoints(points);
    if (s.blocklist) {
      points = Math.max(points, SCORE.blocklist || 0);
      rating = 5;
    }
    return { points, rating, label: labelForRating(rating), reasons };
  }
  NS.scoring = { ratingForPoints, labelForRating, scoreSignals };
})(globalThis.ScamShield = globalThis.ScamShield || {});
