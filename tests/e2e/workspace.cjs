const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { expect } = require('@playwright/test');
const { launch, findPage, state } = require('../electron-fixture.cjs');
const brand = require('../../src/shared/brand.json');

test(
  'compare live pages, switch focus and recover named tabs after restart',
  { timeout: 120000 },
  async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'rill-workspace-'));
    const server = http.createServer((req, res) => {
      const name = req.url === '/b' ? 'River B' : 'River A';
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end(
        '<title>' +
          name +
          '</title><article><h1>' +
          name +
          '</h1><p>Measured channel width and discharge.</p></article>',
      );
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const base = 'http://127.0.0.1:' + server.address().port;
    const shellURL = brand.scheme + '://shell/';
    let app;
    try {
      app = await launch(dir);
      let shell = await findPage(app, shellURL);
      const cmd = (action, value) =>
        shell.evaluate(([a, v]) => window.browserUI.run(a, v), [action, value]);
      await cmd('savePref', { key: 'httpsOnly', value: false });
      await cmd('navigate', base + '/a');
      await findPage(app, base + '/a');
      await shell.getByLabel('Search and organise tabs').click();
      await shell.getByLabel('Group for active tab').fill('Watersheds');
      await shell.getByLabel('Set group', { exact: true }).click();
      await shell.getByLabel('Close tab search').click();
      await cmd('new');
      await cmd('navigate', base + '/b');
      await findPage(app, base + '/b');
      await shell.getByLabel('Search and organise tabs').click();
      await shell.getByLabel('Find tabs').fill('Watersheds');
      await shell.getByLabel('Compare with River A').click();
      const bounds = () =>
        app.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows()[0]
            .contentView.children.map((v) => ({
              url: v.webContents.getURL(),
              bounds: v.getBounds(),
            }))
            .sort((a, b) => a.bounds.x - b.bounds.x),
        );
      await expect
        .poll(async () => (await bounds()).map((x) => x.url))
        .toEqual([base + '/b', base + '/a']);
      const [left, right] = await bounds();
      assert.ok(left.bounds.width > 0 && left.bounds.x + left.bounds.width < right.bounds.x);
      await app.evaluate(({ BrowserWindow }) => {
        const w = BrowserWindow.getAllWindows()[0];
        w.focus();
        w.contentView.children
          .find((v) => v.webContents.getURL().endsWith('/a'))
          .webContents.focus();
      });
      await expect(shell.locator('#address')).toHaveValue(base + '/a');
      await app.close();
      app = undefined;
      app = await launch(dir);
      shell = await findPage(app, shellURL);
      await expect
        .poll(async () => (await bounds()).map((x) => x.url))
        .toEqual([base + '/b', base + '/a']);
      const restored = await state(shell);
      assert.equal(restored.tabs.find((t) => t.id === restored.active).group, 'Watersheds');
      await cmd('split', null);
      assert.equal((await bounds()).length, 1);
    } finally {
      await app?.close();
      server.closeAllConnections();
      await new Promise((r) => server.close(r));
      await fs.rm(dir, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 });
    }
  },
);
