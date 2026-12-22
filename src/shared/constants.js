globalThis.ScamShield = globalThis.ScamShield || {};
(function (NS) {
  'use strict';
  const MAX_VISITS_BEFORE_TRUST = 5;
  const SHIELD_TIMEOUT_MS = 3000;
  const RDAP_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
  const RDAP_TIMEOUT_MS = 8000;
  const REVIEW_BUDGET_MS = 2000;
  const MAX_REVIEW_PAGES = 10;
  const TARGET_ONE_STAR = 20;
  const TARGET_TWO_STAR = 20;
  const MAX_REVIEW_TEXT = 20000;
  const COMPLAINT_RATE_WARN = 0.25;
  const COMPLAINT_RATE_MEDIUM = 0.10;
  const YOUNG_DOMAIN_DAYS = 90;
  const DISCOUNT_WARN_THRESHOLD = 0.8;
  const DISCOUNT_WARN_PERCENT = 80;

  const RATING_BANDS = [
    { min: 0, max: 1, rating: 1 },
    { min: 2, max: 3, rating: 2 },
    { min: 4, max: 5, rating: 3 },
    { min: 6, max: 7, rating: 4 },
    { min: 8, max: Infinity, rating: 5 },
  ];
  const RATING_LABELS = {
    1: 'Safe',
    2: 'Slightly suspicious',
    3: 'Suspicious',
    4: 'Very suspicious',
    5: 'Very suspicious, known dangerous',
  };
  const SCORE = {
    httpsMissing: 2,
    blocklist: 100,
    lookalike: 3,
    randomOrHyphenated: 2,
    countdown: 3,
    fakeRedirect: 4,
    obstructiveScript: 4,
    pressure: 2,
    missingPolicies: 1,
    largeDiscount: 3,
    youngDomain: 2,
    reviewWarning: 2,
  };
  const REASONS = {
    httpsMissing: 'The site is not using a secure HTTPS connection.',
    blocklist: 'This domain is on a local list of known dangerous sites.',
    lookalike: 'The domain name resembles a well-known brand.',
    randomOrHyphenated: 'The domain name looks random, hyphenated, or numeric.',
    countdown: 'The page uses a countdown or expiry timer to pressure visitors.',
    fakeRedirect: 'The page has buttons that link to a different domain.',
    obstructiveScript: 'The page uses blocking overlays or scripts that trap visitors.',
    pressure: 'The page uses urgent, high-pressure language.',
    missingPolicies: 'The page has no privacy policy, terms, or contact information.',
    largeDiscount: 'The page advertises a very large discount.',
    youngDomain: 'The domain was registered very recently.',
    reviewWarning: 'Customer reviews on the site show a high complaint rate.',
  };
  NS.constants = {
    MAX_VISITS_BEFORE_TRUST, SHIELD_TIMEOUT_MS, RDAP_CACHE_TTL_MS, RDAP_TIMEOUT_MS,
    REVIEW_BUDGET_MS, MAX_REVIEW_PAGES, TARGET_ONE_STAR, TARGET_TWO_STAR, MAX_REVIEW_TEXT,
    COMPLAINT_RATE_WARN, COMPLAINT_RATE_MEDIUM, YOUNG_DOMAIN_DAYS, DISCOUNT_WARN_THRESHOLD,
    DISCOUNT_WARN_PERCENT, RATING_BANDS, RATING_LABELS, SCORE, REASONS,
  };
})(globalThis.ScamShield = globalThis.ScamShield || {});
