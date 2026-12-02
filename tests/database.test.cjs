const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Profile } = require('../out/main/database');
const { importHTML, exportHTML } = require('../out/main/bookmark-file');
test('history ranges, bookmark edits, suggestions and bound search', () => {
  const p = new Profile(':memory:');
  try {
    p.visit('https://example.org/a', 'Older', 100);
    p.visit('https://example.org/b', 'Recent', 500);
    p.bookmark('https://example.org/a', 'Saved', 'Work/Papers');
    p.bookmark('https://example.org/a', 'Updated', 'Work/Papers');
    assert.equal(p.links().length, 1);
    assert.equal(p.suggest('example.org')[0].url, 'https://example.org/a');
    p.bookmark('https://example.org/c', 'Moved', 'Archive', p.links()[0].id);
    assert.equal(p.links('Moved')[0].folder, 'Archive');
    p.clearSince(400);
    assert.deepEqual(
      p.history('', 0).map((r) => r.title),
      ['Older'],
    );
    assert.deepEqual(p.history("' OR 1=1", 0), []);
    assert.throws(() => p.bookmark('file:///tmp', 'Local'));
  } finally {
    p.db.close();
  }
});
test('bookmark HTML preserves nesting, Unicode and literal punctuation', () => {
  const source = [
    { id: 1, title: 'A & B <notes>', url: 'https://example.org/?a=1&b=2', folder: 'Work/নদী' },
  ];
  assert.deepEqual(
    importHTML(exportHTML(source)),
    source.map(({ id, ...r }) => r),
  );
});
