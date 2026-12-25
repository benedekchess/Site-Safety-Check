import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync('src/shared/theme.js', 'utf8'), sandbox);
const T = sandbox.ScamShield.theme;

test('every preset defines every color as hex', () => {
  assert.equal(Object.keys(T.PRESETS).length, 6);
  for (const preset of Object.values(T.PRESETS)) {
    for (const [key] of T.COLOR_KEYS) assert.match(preset.colors[key], /^#[0-9a-f]{6}$/i, preset.name + ' ' + key);
  }
});

test('normalize falls back to light, clamps size and drops non-hex colors', () => {
  const t = T.normalize({ preset: 'nope', scale: 9, custom: { bg: 'red;}x{', text: '#000000' } });
  assert.equal(t.preset, 'light');
  assert.equal(t.scale, T.MAX_SCALE);
  assert.equal(t.custom.bg, T.PRESETS.light.colors.bg);
  assert.equal(t.custom.text, '#000000');
});

test('ratings 1-2 are green, 3 orange, 4-5 red, with readable text', () => {
  for (const id of Object.keys(T.PRESETS)) {
    const theme = T.normalize({ preset: id });
    const painted = [1, 2, 3, 4, 5].map((r) => T.ratingColors(theme, r));
    const { safe, warning, danger } = T.PRESETS[id].colors;
    assert.deepEqual(painted.map((c) => c.bg), [safe, safe, warning, danger, danger], id);
    for (const c of painted) assert.ok(T.contrast(c.bg, c.text) >= 3, id + ' ' + c.bg);
  }
  assert.equal(T.ratingColors(T.normalize(null), 3).bg, '#f57c00');
});
