const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { _electron, expect } = require('@playwright/test');
test('launches the browser window', { timeout: 60000 }, async () => {
  const profile = await mkdtemp(path.join(tmpdir(), 'rill-smoke-'));
  let app;
  try {
    const headless = process.platform === 'linux' && !process.env.DISPLAY;
    app = await _electron.launch({
      chromiumSandbox: true,
      args: [
        '.',
        '--user-data-dir=' + profile,
        ...(headless ? ['--ozone-platform=headless', '--disable-gpu'] : []),
      ],
    });
    await app.firstWindow();
    const shell = () => app.windows().find((p) => p.url().includes('://shell/'));
    await expect.poll(() => Boolean(shell())).toBe(true);
    const page = shell();
    await page.getByRole('textbox', { name: 'Address', exact: true }).waitFor({ timeout: 10000 });
    const snapshot = await page.evaluate(() => window.browserUI.run('state'));
    assert.equal(snapshot.tabs.length, 1);
    await app.evaluate(
      ({ dialog }, file) => {
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
        dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false });
      },
      path.join(__dirname, 'fixtures', 'extension'),
    );
    await page.evaluate(() => window.browserUI.run('extensionAdd'));
    const entries = await page.evaluate(() => window.browserUI.run('extensionList'));
    assert.equal(entries[0].name, 'Rill test fixture');
    await page.evaluate((id) => window.browserUI.run('extensionRemove', id), entries[0].id);
    assert.deepEqual(await page.evaluate(() => window.browserUI.run('extensionList')), []);
    await page.evaluate(() => window.browserUI.run('private'));
    await expect
      .poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length))
      .toBe(2);
    const persistent = await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows().map((w) =>
        w.contentView.children[0].webContents.session.isPersistent(),
      ),
    );
    assert.deepEqual(persistent, [false, false]);
    await page.evaluate(() =>
      window.browserUI.run('setPermission', {
        origin: 'https://example.org',
        kind: 'camera',
        decision: 'block',
      }),
    );
    const rules = await page.evaluate(() => window.browserUI.run('permissions'));
    assert.equal(rules[0].decision, 'block');
    assert.ok(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length));
  } finally {
    await app?.close();
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
});
