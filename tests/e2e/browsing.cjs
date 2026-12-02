const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { _electron, expect } = require('@playwright/test');
const brand = require('../../src/shared/brand.json');
async function launch(profile) {
  const args = ['.', '--user-data-dir=' + profile];
  if (process.platform === 'linux' && !process.env.DISPLAY)
    args.push('--ozone-platform=headless', '--disable-gpu');
  const app = await _electron.launch({ args, chromiumSandbox: true, timeout: 45000 });
  await app.firstWindow();
  return app;
}
async function findPage(app, url) {
  const match = () => app.windows().find((p) => p.url() === url);
  await expect.poll(() => Boolean(match()), { timeout: 10000 }).toBe(true);
  return match();
}
async function state(shell) {
  return shell.evaluate(() => window.browserUI.run('state'));
}
test(
  'navigate, bookmark, isolate private data, restore and close through the UI',
  { timeout: 120000 },
  async () => {
    const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'rill-browse-'));
    const server = http.createServer((req, res) => {
      if (req.url === '/download') {
        res.writeHead(200, {
          'Content-Disposition': 'attachment; filename="river.txt"',
          'Content-Type': 'application/octet-stream',
        });
        res.end('water');
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(
        '<!doctype html><title>River atlas</title><h1>River atlas</h1><p>River reach</p><a href="/download">Download sample</a>',
      );
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const base = 'http://127.0.0.1:' + server.address().port,
      fixture = base + '/atlas',
      priv = base + '/private';
    const shellURL = brand.scheme + '://shell/',
      local = (page) => brand.scheme + '://' + page + '/';
    let app;
    try {
      app = await launch(profile);
      let shell = await findPage(app, shellURL);
      const address = shell.getByRole('textbox', { name: 'Address', exact: true });
      const go = async (value) => {
        await address.fill(value);
        await address.press('Enter');
      };
      await go(local('settings'));
      const settings = await findPage(app, local('settings'));
      await settings.getByLabel('HTTPS-only browsing').uncheck();
      await expect
        .poll(() =>
          shell.evaluate(() => window.browserUI.run('preferences').then((p) => p.httpsOnly)),
        )
        .toBe(false);
      await shell.locator('.strip > button[aria-label="New tab"]').click();
      await go(fixture);
      const guest = await findPage(app, fixture);
      await expect(guest.locator('h1')).toHaveText('River atlas');
      assert.deepEqual(
        await guest.evaluate(() => [typeof window.browserUI, typeof require, typeof process]),
        ['undefined', 'undefined', 'undefined'],
      );
      await shell.evaluate(() => window.browserUI.run('find', { q: 'River', next: false }));
      await expect(shell.locator('.findbox span')).toHaveText('1 / 2');
      await shell.evaluate(() => window.browserUI.run('find', { q: 'River', next: true }));
      await expect(shell.locator('.findbox span')).toHaveText('2 / 2');
      await shell.evaluate(() => window.browserUI.run('stopFind'));
      const dest = path.join(profile, 'river.txt');
      await app.evaluate(({ session }, file) => {
        session
          .fromPartition('persist:web')
          .once('will-download', (_event, item) => item.setSavePath(file));
      }, dest);
      await guest.getByRole('link', { name: 'Download sample' }).click();
      await expect
        .poll(() =>
          shell.evaluate(() => window.browserUI.run('downloads').then((r) => r[0]?.status)),
        )
        .toBe('completed');
      assert.equal(await fs.readFile(dest, 'utf8'), 'water');
      await shell.evaluate(() => window.browserUI.run('source'));
      await expect
        .poll(() =>
          shell.evaluate(() =>
            window.browserUI.run('state').then((s) => s.tabs.find((t) => t.id === s.active).url),
          ),
        )
        .toBe('view-source:' + fixture);
      await shell.evaluate(() => window.browserUI.run('close'));
      await shell.getByRole('button', { name: 'Bookmark page', exact: true }).click();
      await expect(shell.locator('.bookbar button')).toHaveText('River atlas');
      await shell.locator('.tab.selected .tab-close').click();
      assert.equal((await state(shell)).tabs.length, 1);
      await app.evaluate(({ BrowserWindow }) => {
        const w = BrowserWindow.getAllWindows()[0];
        w.focus();
        const wc = w.contentView.children[0].webContents;
        wc.focus();
        for (const type of ['keyDown', 'keyUp'])
          wc.sendInputEvent({
            type,
            keyCode: 'T',
            modifiers: [process.platform === 'darwin' ? 'meta' : 'control', 'shift'],
          });
      });
      await findPage(app, fixture);
      await go(local('bookmarks'));
      const bookmarks = await findPage(app, local('bookmarks'));
      await expect(bookmarks.locator('.details button')).toHaveText('River atlas');
      await shell.evaluate(() => window.browserUI.run('private'));
      const second = () => app.windows().find((p) => p.url() === shellURL && p !== shell);
      await expect.poll(() => !!second()).toBe(true);
      await second().locator('#address').fill(priv);
      await second().locator('#address').press('Enter');
      await findPage(app, priv);
      const sessions = await app.evaluate(
        ({ webContents }, address) =>
          webContents
            .getAllWebContents()
            .filter((w) => w.getURL() === address)
            .map((w) => w.session.isPersistent()),
        priv,
      );
      assert.deepEqual(sessions, [false]);
      assert.equal(
        (await second().evaluate(() => window.browserUI.run('bookmarks', { q: '', offset: 0 })))
          .rows.length,
        0,
      );
      await app.close();
      app = undefined;
      app = await launch(profile);
      shell = await findPage(app, shellURL);
      const restored = await state(shell);
      assert.equal(restored.tabs.length, 2);
      assert.equal(restored.tabs.filter((t) => t.discarded).length, 1);
      const entries = await shell.evaluate(() =>
        window.browserUI.run('history', { q: '', offset: 0 }),
      );
      assert.ok(entries.some((x) => x.url === fixture));
      assert.ok(entries.every((x) => x.url !== priv));
      const saved = await shell.evaluate(() =>
        window.browserUI.run('bookmarks', { q: '', offset: 0 }),
      );
      assert.equal(saved.rows[0].url, fixture);
    } finally {
      await app?.close();
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
      await fs.rm(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 });
    }
  },
);
