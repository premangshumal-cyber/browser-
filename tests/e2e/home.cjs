const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const { expect } = require('@playwright/test');
const { launch, findPage, state } = require('../electron-fixture.cjs');
const { scheme } = require('../../src/shared/brand.json');
test(
  'new-tab search, shortcut editing, restart and private window isolation',
  { timeout: 120000 },
  async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'rill-home-'));
    const server = http.createServer((_req, res) => {
      res.setHeader('Content-Type', 'text/html');
      res.end('<title>Local fixture</title><h1>Local fixture</h1>');
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const base = 'http://127.0.0.1:' + server.address().port;
    const shellURL = scheme + '://shell/',
      homeURL = scheme + '://newtab/';
    let app;
    try {
      app = await launch(dir);
      let shell = await findPage(app, shellURL),
        home = await findPage(app, homeURL);
      const cmd = (action, value) =>
        shell.evaluate(([a, v]) => window.browserUI.run(a, v), [action, value]);
      await expect(
        home.getByRole('navigation', { name: 'Shortcuts' }).getByRole('button'),
      ).toHaveText(['YouTube', 'Gmail', 'Google', 'GitHub', 'Netflix', 'Add shortcut']);
      await cmd('savePref', { key: 'httpsOnly', value: false });
      await cmd('savePref', { key: 'engine', value: 'Brave' });
      await cmd('savePref', { key: 'theme', value: 'dark' });
      await expect(home.locator('html')).toHaveAttribute('data-theme', 'dark');
      await app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].setContentSize(680, 460),
      );
      await expect.poll(() => home.evaluate(() => innerWidth)).toBe(680);
      assert.equal(
        await home.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
      );
      await home.getByLabel('Add shortcut', { exact: true }).click();
      const dialog = home.getByRole('dialog');
      await dialog.getByLabel('Name', { exact: true }).fill('Atlas');
      await dialog.getByLabel('Website address').fill('javascript:alert(1)');
      await dialog.getByRole('button', { name: 'Save', exact: true }).click();
      await expect(dialog.getByRole('alert')).toContainText('valid HTTP or HTTPS');
      await dialog.getByLabel('Website address').fill('github.com');
      await dialog.getByRole('button', { name: 'Save', exact: true }).click();
      await expect(dialog.getByRole('alert')).toContainText('already exists');
      await dialog.getByLabel('Website address').fill(base + '/atlas');
      await dialog.getByRole('button', { name: 'Save', exact: true }).click();
      await home
        .getByRole('button', { name: 'Atlas', exact: true })
        .click()
        .catch((error) => {
          if (!home.isClosed()) throw error;
        });
      await findPage(app, base + '/atlas');
      await shell.getByRole('button', { name: 'Home', exact: true }).click();
      home = await findPage(app, homeURL);
      await expect(home.getByRole('button', { name: 'Atlas', exact: true })).toBeVisible();
      // Resolve the selected engine and a built-in tile against a local test server.
      await app.evaluate(({ session }, base) => {
        const rules = {
          'https://search.brave.com/search?q=river%20atlas': base + '/search',
          'https://www.youtube.com/': base + '/video',
        };
        session
          .fromPartition('persist:web')
          .webRequest.onBeforeRequest(
            { urls: ['https://search.brave.com/*', 'https://www.youtube.com/*'] },
            (d, done) => done(rules[d.url] ? { redirectURL: rules[d.url] } : { cancel: true }),
          );
      }, base);
      const input = home.getByRole('textbox', { name: 'Search the web' });
      await input.fill('river atlas');
      // The trusted home view is destroyed when navigation moves to the network session.
      await input.press('Enter').catch((error) => {
        if (!home.isClosed()) throw error;
      });
      await findPage(app, base + '/search');
      await cmd('home');
      home = await findPage(app, homeURL);
      await home
        .getByRole('button', { name: 'YouTube', exact: true })
        .click()
        .catch((error) => {
          if (!home.isClosed()) throw error;
        });
      await findPage(app, base + '/video');
      await cmd('home');
      home = await findPage(app, homeURL);
      await cmd('private');
      const other = () => app.windows().find((p) => p.url() === homeURL && p !== home);
      await expect.poll(() => !!other()).toBe(true);
      await expect(
        other().getByRole('button', { name: 'Add shortcut', exact: true }),
      ).toBeVisible();
      await expect(other().getByRole('button', { name: 'Atlas', exact: true })).toHaveCount(0);
      await app.close();
      app = undefined;
      app = await launch(dir);
      shell = await findPage(app, shellURL);
      home = await findPage(app, homeURL);
      const atlas = home.getByRole('button', { name: 'Atlas', exact: true });
      await atlas.focus();
      await home.getByLabel('Edit Atlas', { exact: true }).click();
      await home.getByLabel('Name', { exact: true }).fill('River atlas');
      await home.getByRole('button', { name: 'Save', exact: true }).click();
      await home.getByRole('button', { name: 'River atlas', exact: true }).focus();
      await home.getByLabel('Edit River atlas', { exact: true }).click();
      await home.getByLabel('Remove shortcut', { exact: true }).click();
      await expect(home.getByRole('button', { name: 'River atlas', exact: true })).toHaveCount(0);
      assert.deepEqual((await state(shell)).shortcuts, []);
    } finally {
      await app?.close();
      server.closeAllConnections();
      await new Promise((r) => server.close(r));
      await fs.rm(dir, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 });
    }
  },
);
