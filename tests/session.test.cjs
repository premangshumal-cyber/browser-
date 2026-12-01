const { test } = require('node:test');
const assert = require('node:assert/strict');
const { recover } = require('../out/main/session-state');
test('recovers valid tabs, discards invalid addresses and clamps selection', () => {
  const result = recover([
    {
      active: 8,
      tabs: [
        null,
        { url: 'file:///tmp/x' },
        { url: 'https://example.net/', pinned: true },
        { url: 'rill://settings/' },
      ],
    },
  ]);
  assert.equal(result[0].active, 1);
  assert.equal(result[0].tabs.length, 2);
  assert.equal(result[0].tabs[0].pinned, true);
  assert.deepEqual(recover({}), []);
});
