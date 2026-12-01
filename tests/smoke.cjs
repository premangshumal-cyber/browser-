const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { _electron } = require('@playwright/test');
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
    const page = await app.firstWindow();
    await page.locator('main').waitFor({ state: 'attached' });
    assert.ok(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length));
  } finally {
    await app?.close();
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
});
