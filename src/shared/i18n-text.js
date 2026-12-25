globalThis.ScamShield = globalThis.ScamShield || {};
(function (NS) {
  'use strict';
  NS.i18n = {
    shieldChecking: 'Checking site safety\u2026',
    scanningAi: 'Scanning with AI\u2026',
    modalTitle: 'Suspicious website',
    continueButton: 'Continue to site',
    skipButton: "Don't show again for this site",
    searchReviewsButton: 'Search Google reviews',
    noResult: 'No scan result for this site yet.',
    popupTitle: 'Site Safety Check',
    domainAgeToggle: 'Check domain age',
    domainAgeToggleDesc: "Sends the domain name to the registry RDAP server to check its age.",
    resetVisitsButton: 'Reset visit counts',
    skippedHeading: 'Skipped domains',
    removeSkip: 'Remove',
    trustHigh: 'High',
    trustMedium: 'Medium',
    trustLow: 'Low',
    trustUnknown: 'Unknown',
    reviewSummary: 'Checked {oneStar} one-star and {twoStar} two-star reviews.',
    reviewNoReviews: 'No product reviews were found on this page.',
    reviewWarning: 'A high share of reviews report non-delivery or items not as described.',
    settingsPrivacy: 'Privacy: data is stored locally in your browser. No analytics or telemetry.',
    apiKeyMissingTitle: 'AI safety scanning not configured',
    apiKeyMissingBody: 'Site Safety Check uses an AI provider to scan websites. Enter an API key to enable scanning.',
    apiKeyLabel: 'API key:',
    providerLabel: 'AI provider:',
    providerGroq: 'Groq',
    providerGoogle: 'Google',
    modelLabel: 'Model:',
    saveApiKey: 'Save',
    testApiKey: 'Test key',
    removeApiKey: 'Remove API key',
    apiKeySaved: 'API key saved.',
    apiKeyTestOk: 'API key works.',
    apiKeyTestFail: 'API key test failed.',
    aiScanEnabledLabel: 'Enable AI scanning',
    aiScanEnabledDesc: 'Send page content to your AI provider for safety analysis.',
    aiResultSafe: 'AI considers this site safe.',
    aiResultUnsafe: 'AI flagged this site as suspicious.',
    aiError: 'AI scan failed.',
    safeTitle: 'Site Safety Check',
    safeBody: 'AI considers this site safe.',
    safeButton: 'OK',
  };
  function format(template, values) {
    return String(template).replace(/\{([^}]+)\}/g, (_, k) => values[k] !== undefined ? String(values[k]) : '{' + k + '}');
  }
  NS.i18n.format = format;
})(globalThis.ScamShield = globalThis.ScamShield || {});
