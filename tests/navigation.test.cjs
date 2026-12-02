const { test } = require('node:test');
const assert = require('node:assert/strict');
const { resolveAddress } = require('../out/shared/navigation');
test('classifies addresses, searches and disallowed schemes', () => {
  assert.equal(resolveAddress('example.org', 'Brave'), 'https://example.org/');
  assert.equal(resolveAddress('localhost:8080/a', 'Bing'), 'https://localhost:8080/a');
  assert.equal(resolveAddress('two words', 'DuckDuckGo'), 'https://duckduckgo.com/?q=two%20words');
  assert.equal(resolveAddress('rill://history', 'Bing'), 'rill://history/');
  assert.throws(() => resolveAddress('file:///etc/passwd', 'Brave'));
});
test('one-search shortcuts leave the configured default unchanged', () => {
  assert.equal(
    resolveAddress('!br river maps', 'Bing'),
    'https://search.brave.com/search?q=river%20maps',
  );
  assert.equal(resolveAddress('river maps', 'Bing'), 'https://www.bing.com/search?q=river%20maps');
});
