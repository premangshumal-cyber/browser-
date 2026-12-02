const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Profile } = require('../out/main/database');
const { secureSession } = require('../out/main/privacy');
test('network policy composes upgrades with offline filters and honours both toggles', () => {
  const profile = new Profile(':memory:');
  let intercept, check;
  const session = {
    webRequest: {
      onBeforeSendHeaders() {},
      onBeforeRequest(fn) {
        intercept = fn;
      },
    },
    setPermissionCheckHandler(fn) {
      check = fn;
    },
    setPermissionRequestHandler() {},
  };
  secureSession(session, profile, () => undefined);
  const wc = { getURL: () => 'https://example.org/', isDestroyed: () => false };
  const request = (url, resourceType = 'script') => {
    let result;
    intercept(
      {
        id: 1,
        url,
        resourceType,
        webContents: wc,
        referrer: 'https://example.org/',
        webContentsId: 3,
      },
      (r) => {
        result = r;
      },
    );
    return result;
  };
  try {
    assert.equal(request('http://example.org/file').redirectURL, 'https://example.org/file');
    assert.equal(request('https://doubleclick.net/track.js').cancel, true);
    profile.write('siteRules', { 'https://example.org': 'off' });
    assert.deepEqual(request('https://doubleclick.net/track.js'), {});
    profile.write('siteRules', { 'https://example.org': 'on' });
    profile.write('blocker', false);
    assert.equal(request('https://doubleclick.net/track.js').cancel, true);
    profile.write('siteRules', {});
    profile.write('blocker', false);
    assert.deepEqual(request('https://doubleclick.net/track.js'), {});
    assert.ok(request('http://example.org/', 'mainFrame').redirectURL);
    profile.write('httpsOnly', false);
    assert.deepEqual(request('http://example.org/', 'mainFrame'), {});
    const site = 'https://example.org',
      wc = { getURL: () => site + '/' };
    profile.db.prepare('INSERT INTO permissions VALUES(?,?,?)').run(site, 'camera', 'allow');
    assert.ok(check(wc, 'media', site, { isMainFrame: true, mediaType: 'video' }));
    assert.equal(check(wc, 'media', site, { isMainFrame: true, mediaType: 'audio' }), false);
    assert.equal(check(wc, 'media', site, { isMainFrame: false, mediaType: 'video' }), false);
  } finally {
    profile.db.close();
  }
});
