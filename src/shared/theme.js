globalThis.ScamShield = globalThis.ScamShield || {};
(function (NS) {
  'use strict';
  const STORAGE_KEY = 'theme';
  const MIN_SCALE = 0.8;
  const MAX_SCALE = 1.5;

  // [key, label shown in the custom editor]
  const COLOR_KEYS = [
    ['bg', 'Popup background'], ['text', 'Main text'], ['muted', 'Secondary text'], ['border', 'Borders'],
    ['button', 'Button background'], ['buttonText', 'Button text'],
    ['accent', 'Primary button'], ['accentText', 'Primary button text'],
    ['input', 'Input background'], ['inputText', 'Input text'],
    ['safe', 'Safe (1/5)'], ['caution', 'Rating 2/5'], ['warning', 'Rating 3/5'], ['high', 'Rating 4/5'],
    ['danger', 'Danger (5/5)'], ['bannerText', 'Text on rating colors'], ['backdrop', 'Page dimming'], ['spinner', 'Loading spinner'],
  ];

  // Values are in the same order as COLOR_KEYS.
  function palette(name, values) {
    const colors = {};
    const list = values.split(' ');
    COLOR_KEYS.forEach((entry, i) => { colors[entry[0]] = '#' + list[i]; });
    return { name, colors };
  }

  const PRESETS = {
    light: palette('Light', 'ffffff 1a1a1a 555555 dddddd ffffff 1a1a1a 1a73e8 ffffff ffffff 1a1a1a 2e7d32 8fb82e f57c00 d84315 b00020 ffffff 14281f 1a73e8'),
    dark: palette('Dark', '1e1e1e eeeeee aaaaaa 3a3a3a 2d2d2d eeeeee 4c8df6 0d1117 2a2a2a eeeeee 57b85c a8d65c ff9800 ff6e40 ef5350 111111 000000 4c8df6'),
    latte: palette('Catppuccin Latte', 'eff1f5 4c4f69 6c6f85 bcc0cc ccd0da 4c4f69 1e66f5 eff1f5 e6e9ef 4c4f69 40a02b df8e1d fe640b e64553 d20f39 ffffff 4c4f69 1e66f5'),
    frappe: palette('Catppuccin Frappé', '303446 c6d0f5 a5adce 51576d 414559 c6d0f5 8caaee 232634 292c3c c6d0f5 a6d189 e5c890 ef9f76 ea999c e78284 232634 232634 8caaee'),
    macchiato: palette('Catppuccin Macchiato', '24273a cad3f5 a5adcb 494d64 363a4f cad3f5 8aadf4 181926 1e2030 cad3f5 a6da95 eed49f f5a97f ee99a0 ed8796 181926 181926 8aadf4'),
    mocha: palette('Catppuccin Mocha', '1e1e2e cdd6f4 a6adc8 45475a 313244 cdd6f4 89b4fa 11111b 181825 cdd6f4 a6e3a1 f9e2af fab387 eba0ac f38ba8 11111b 11111b 89b4fa'),
  };

  function isHex(value) { return /^#[0-9a-f]{6}$/i.test(String(value)); }

  // Stored data ends up inside style attributes, so anything that is not a plain hex color is dropped.
  function normalize(stored) {
    const s = stored || {};
    const preset = s.preset === 'custom' || Object.prototype.hasOwnProperty.call(PRESETS, s.preset) ? s.preset : 'light';
    const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, Number(s.scale) || 1));
    let custom = null;
    if (s.custom) {
      custom = {};
      for (const [key] of COLOR_KEYS) custom[key] = isHex(s.custom[key]) ? s.custom[key] : PRESETS.light.colors[key];
    }
    return { preset, scale, custom };
  }

  function colorsFor(theme) {
    if (theme.preset === 'custom') return theme.custom || PRESETS.light.colors;
    return PRESETS[theme.preset].colors;
  }

  function cssName(key) { return '--ss-' + key.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()); }

  function apply(element, theme) {
    const colors = colorsFor(theme);
    for (const [key] of COLOR_KEYS) element.style.setProperty(cssName(key), colors[key]);
    element.style.setProperty('--ss-scale', String(theme.scale));
  }

  const RATING_KEYS = ['safe', 'caution', 'warning', 'high', 'danger'];

  function luminance(hex) {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function contrast(a, b) {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  }

  // Background and text for a popup showing this rating. The theme's own text color is kept
  // while it stays readable, otherwise black or white, whichever reads better.
  function ratingColors(theme, rating) {
    const colors = colorsFor(theme);
    const bg = colors[RATING_KEYS[Math.min(5, Math.max(1, Number(rating) || 1)) - 1]];
    let text = colors.bannerText;
    if (contrast(bg, text) < 3) text = contrast(bg, '#000000') > contrast(bg, '#ffffff') ? '#000000' : '#ffffff';
    return { bg, text };
  }

  // Call after apply(): repaints the popup background and its text in the rating color.
  function applyRating(element, theme, rating) {
    const { bg, text } = ratingColors(theme, rating);
    element.style.setProperty('--ss-bg', bg);
    element.style.setProperty('--ss-text', text);
    element.style.setProperty('--ss-muted', text);
  }

  async function load() {
    try {
      const data = await globalThis.browser.storage.local.get(STORAGE_KEY);
      return normalize(data[STORAGE_KEY]);
    } catch { return normalize(null); }
  }

  async function save(theme) {
    await globalThis.browser.storage.local.set({ [STORAGE_KEY]: normalize(theme) });
  }

  NS.theme = { STORAGE_KEY, MIN_SCALE, MAX_SCALE, COLOR_KEYS, PRESETS, normalize, colorsFor, cssName, apply, ratingColors, applyRating, contrast, load, save };
})(globalThis.ScamShield = globalThis.ScamShield || {});
