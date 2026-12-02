const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { expect } = require('@playwright/test');
const { launch, findPage, state } = require('../electron-fixture.cjs');
const brand = require('../../src/shared/brand.json');
test(
  'isolates account storage, clears all containers and applies site protection choices',
  { timeout: 120000 },
  async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'rill-containers-'));
    const seen = new Map();
    const server = http.createServer((req, res) => {
      seen.set(req.url, req.headers['sec-gpc']);
      res.setHeader('Content-Type', 'text/html');
      res.end('<title>Accounts</title><p>Local accounts</p>');
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const base = 'http://127.0.0.1:' + server.address().port;
    let app;
    try {
      app = await launch(dir);
      const shell = await findPage(app, brand.scheme + '://shell/');
      const cmd = (a, v) => shell.evaluate(([a, v]) => window.browserUI.run(a, v), [a, v]);
      await cmd('savePref', { key: 'httpsOnly', value: false });
      await cmd('navigate', base + '/default');
      const personal = await findPage(app, base + '/default');
      await personal.evaluate(() => {
        document.cookie = 'account=default; path=/';
        localStorage.setItem('project', 'first');
      });
      await cmd('container', { name: 'Work' });
      await cmd('navigate', base + '/work');
      const work = await findPage(app, base + '/work');
      assert.deepEqual(
        await work.evaluate(() => [document.cookie, localStorage.getItem('project')]),
        ['', null],
      );
      await work.evaluate(() => {
        document.cookie = 'account=work; path=/';
        localStorage.setItem('project', 'second');
      });
      assert.equal(await personal.evaluate(() => document.cookie), 'account=default');
      assert.equal(seen.get('/work'), '1');
      await shell.getByLabel('Site protections', { exact: true }).click();
      await shell.getByLabel('Blocking for this site').selectOption('off');
      await expect.poll(async () => (await cmd('sitePanel')).mode).toBe('off');
      await shell.getByLabel('Close site protections').click();
      assert.equal((await state(shell)).tabs.at(-1).container, 'Work');
      await cmd('savePref', { key: 'gpc', value: false });
      await cmd('navigate', base + '/work-next');
      await findPage(app, base + '/work-next');
      assert.equal(seen.has('/work-next'), true);
      assert.equal(seen.get('/work-next'), undefined);
      await cmd('clearData', { hours: 0, siteData: true, rules: true });
      assert.equal((await cmd('sitePanel')).mode, 'default');
      assert.deepEqual(
        await personal.evaluate(() => [document.cookie, localStorage.getItem('project')]),
        ['', null],
      );
      assert.deepEqual(
        await work.evaluate(() => [document.cookie, localStorage.getItem('project')]),
        ['', null],
      );
    } finally {
      await app?.close();
      server.closeAllConnections();
      await new Promise((r) => server.close(r));
      await fs.rm(dir, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 });
    }
  },
);
