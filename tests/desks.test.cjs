const { test } = require('node:test');
const assert = require('node:assert/strict');
const { unpack } = require('../out/main/desks');
test('portable workspaces validate format, bounded ratios, container identity and tab schemes', () => {
  const window = {
    active: 0,
    ratio: 999,
    tabs: [{ url: 'file:///tmp/a' }, { url: 'https://example.org/', container: '../../x' }],
  };
  const safe = unpack({ format: 'rill-workspace', version: 1, name: 'River', window });
  assert.deepEqual(
    safe.window.tabs.map((t) => t.url),
    ['https://example.org/'],
  );
  assert.equal(safe.window.tabs[0].container, 'Default');
  assert.equal(safe.window.ratio, 50);
  assert.throws(() => unpack({ format: 'rill-workspace', version: 2, name: 'River', window }));
});
