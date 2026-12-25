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
