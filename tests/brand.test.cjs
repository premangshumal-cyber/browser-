const { test } = require('node:test');
const assert = require('node:assert/strict');
const brand = require('../src/shared/brand.json');
test('brand has a valid internal scheme and application identifier', () => {
  assert.match(brand.scheme, /^[a-z][a-z0-9-]+$/);
  assert.match(brand.appId, /^[a-z]+(\.[a-z]+)+$/);
});
