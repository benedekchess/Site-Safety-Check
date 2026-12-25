import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (t) => JSON.parse(fs.readFileSync(`manifests/manifest.${t}.json`, 'utf8'));

test('both browsers inject the content script and expose its stylesheet', () => {
  const chromium = read('chromium');
  const firefox = read('firefox');
  assert.ok(chromium.content_scripts.length);
  assert.deepEqual(firefox.content_scripts, chromium.content_scripts);
  assert.deepEqual(firefox.web_accessible_resources, chromium.web_accessible_resources);
  assert.equal(firefox.version, chromium.version);
});
