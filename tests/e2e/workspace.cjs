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
        const right = w.contentView.children.find((v) =>
          v.webContents.getURL().endsWith('/a'),
        ).webContents;
        right.focus();
        right.sendInputEvent({ type: 'mouseDown', button: 'left', x: 25, y: 24, clickCount: 1 });
        right.sendInputEvent({ type: 'mouseUp', button: 'left', x: 25, y: 24, clickCount: 1 });
      });
      await expect(shell.locator('#address')).toHaveValue(base + '/a');
      await app.evaluate(({ BrowserWindow }) => {
        BrowserWindow.getAllWindows()[0]
          .contentView.children.find((v) => v.webContents.getURL().endsWith('/b'))
          .webContents.focus();
      });
      const beforeQuit = await state(shell);
      assert.equal(beforeQuit.tabs.find((t) => t.id === beforeQuit.active).url, base + '/a');
      await app.close();
      app = undefined;
      app = await launch(dir);
      shell = await findPage(app, shellURL);
      await expect
        .poll(async () => (await bounds()).map((x) => x.url))
        .toEqual([base + '/b', base + '/a']);
      const restored = await state(shell);
      assert.equal(restored.tabs.find((t) => t.id === restored.active).group, 'Watersheds');
      await app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].setContentSize(1150, 720),
      );
      await cmd('savePref', { key: 'verticalTabs', value: true });
      await expect(shell.locator('html')).toHaveAttribute('data-vertical', 'true');
      await cmd('splitRatio', 67);
      const [wide, narrow] = await bounds();
      const shellWidth = await app.evaluate(
        ({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getContentSize()[0],
      );
      assert.equal(wide.bounds.x, shellWidth >= 900 ? 200 : 0);
      assert.equal(
        await shell.evaluate(() => matchMedia('(min-width:900px)').matches),
        shellWidth >= 900,
      );
      assert.ok(wide.bounds.width > narrow.bounds.width);
      await shell.getByLabel('Search and organise tabs').click();
      await shell.getByLabel('Workspace name').fill('Basin comparison');
      await shell.getByLabel('Save workspace', { exact: true }).click();
      await expect(shell.getByRole('status')).toHaveText('Workspace saved');
      await shell.getByLabel('Close tab search').click();
      const savedDesk = (await cmd('deskList'))[0];
      const file = path.join(dir, 'basin.rill.json');
      await app.evaluate(({ dialog }, file) => {
        dialog.showSaveDialog = async () => ({ canceled: false, filePath: file });
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
      }, file);
      await cmd('deskExport', savedDesk.id);
      assert.equal(JSON.parse(await fs.readFile(file, 'utf8')).window.ratio, 67);
      await cmd('deskRemove', savedDesk.id);
      await cmd('deskImport');
      const imported = (await cmd('deskList'))[0];
      await cmd('deskOpen', imported.id);
      const reopened = () => app.windows().find((p) => p !== shell && p.url() === shellURL);
      await expect.poll(() => !!reopened()).toBe(true);
      assert.equal((await state(reopened())).split.length, 2);
      const secondWindow = await app.browserWindow(reopened());
      await secondWindow.evaluate((w) => w.close());
      await expect.poll(() => !!reopened()).toBe(false);
      await cmd('split', null);
      assert.equal((await bounds()).length, 1);
      const guest = await findPage(app, base + '/a');
      await guest.evaluate(() => {
        const range = document.createRange();
        range.selectNodeContents(document.querySelector('p'));
        getSelection().removeAllRanges();
        getSelection().addRange(range);
      });
      for (const [op, ext, magic] of [
        ['pagePDF', 'pdf', '%PDF'],
        ['pageImage', 'png', 'PNG'],
      ]) {
        const dest = path.join(dir, 'page.' + ext);
        await app.evaluate(({ dialog }, p) => {
          dialog.showSaveDialog = async () => ({ canceled: false, filePath: p });
        }, dest);
        await cmd(op);
        assert.ok((await fs.readFile(dest)).subarray(0, 8).toString('ascii').includes(magic));
      }
      await cmd('captureArticle');
      const desk = await findPage(app, brand.scheme + '://reading/');
      await expect(desk.locator('.reading-text')).toContainText('Measured channel width');
      await expect(desk.locator('blockquote')).toContainText('Measured channel width');
      await desk.getByLabel('Article notes', { exact: true }).fill('Compare floodplain sections');
      await desk.getByLabel('Mark as read').check();
      const dest = path.join(dir, 'notes.md');
      await app.evaluate(({ dialog }, p) => {
        dialog.showSaveDialog = async () => ({ canceled: false, filePath: p });
      }, dest);
      await desk.getByLabel('Export article and notes').click();
      await expect
        .poll(async () => await fs.readFile(dest, 'utf8').catch(() => ''))
        .toContain('Compare floodplain sections');
      await desk.getByLabel('Back to reading list').click();
      await desk.getByLabel('Search saved articles').fill('floodplain');
      await desk.getByLabel('Read River A').click();
      await expect(desk.getByLabel('Article notes', { exact: true })).toHaveValue(
        'Compare floodplain sections',
      );
      await cmd('private');
      const other = () => app.windows().find((p) => p.url() === shellURL && p !== shell);
      await expect.poll(() => !!other()).toBe(true);
      assert.deepEqual(
        await other().evaluate(() => window.browserUI.run('readingList', { q: '', offset: 0 })),
        [],
      );
    } finally {
      await app?.close();
      server.closeAllConnections();
      await new Promise((r) => server.close(r));
      await fs.rm(dir, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 });
    }
  },
);
