const { test } = require('node:test');
const assert = require('node:assert/strict');
const { cleanLink, isContainer } = require('../out/shared/site');
test('clean links keep functional encoding, duplicate keys, fragments and signed query strings', () => {
  const raw = 'https://example.org/a?b=a%20b&utm_source=foo&b=%2F&fbclid=23#p';
  assert.equal(cleanLink(raw), 'https://example.org/a?b=a%20b&b=%2F#p');
  assert.equal(cleanLink('https://example.org/?utm_medium=foo#p'), 'https://example.org/#p');
  for (const key of ['X-Amz-Signature', 'sig', 'token', 'SAMLRequest']) {
    const signed = raw.replace('utm_source', key);
    assert.equal(cleanLink(signed), signed);
  }
  assert.throws(() => cleanLink('file:///etc'));
  assert.equal(isContainer('../../'), false);
});
