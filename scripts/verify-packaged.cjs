// Exercise the packaged binary using Chromium's page-only debugger. Production Node inspection stays disabled.
const { spawn } = require('node:child_process');
const { mkdir, mkdtemp, readFile, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { chromium, expect } = require('@playwright/test');
const brand = require('../src/shared/brand.json');
async function verify() {
  const executable = process.argv[2];
  if (!executable) throw new Error('Pass a packaged executable path.');
  const [mode = 'fresh', profile] = process.argv.slice(3);
  if (!['fresh', 'seed', 'upgrade'].includes(mode) || (mode !== 'fresh' && !profile))
    throw new Error('Pass seed or upgrade with a test profile directory.');
  const dir = profile || (await mkdtemp(path.join(tmpdir(), 'rill-retail-')));
  await mkdir(dir, { recursive: true });
  // An earlier binary may have left its previous ephemeral debugger port here.
  await rm(path.join(dir, 'DevToolsActivePort'), { force: true });
  const args = [
    '--user-data-dir=' + dir,
    '--remote-debugging-port=0',
    '--remote-debugging-address=127.0.0.1',
  ];
  if (process.platform === 'linux' && !process.env.DISPLAY)
    args.push('--ozone-platform=headless', '--disable-gpu');
  const proc = spawn(path.resolve(executable), args, { stdio: ['ignore', 'ignore', 'pipe'] });
  let errors = '';
  proc.stderr.on('data', (b) => {
    errors = (errors + b).slice(-5000);
  });
  let browser;
  const exit = new Promise((resolve) => {
    proc.once('error', (e) => resolve(String(e)));
    proc.once('exit', (code, signal) => resolve(String(code ?? signal)));
  });
  try {
    let port;
    for (let i = 0; i < 150 && !port; i++) {
      if (proc.exitCode !== null || proc.signalCode)
        throw new Error('Packaged app exited: ' + errors);
      try {
        port = Number(
          (await readFile(path.join(dir, 'DevToolsActivePort'), 'utf8')).split('\n')[0],
        );
      } catch {}
      if (!port) await delay(200);
    }
    if (!port) throw new Error('Packaged window did not start. ' + errors);
    browser = await chromium.connectOverCDP('http://127.0.0.1:' + port);
    const shell = () =>
      browser
        .contexts()
        .flatMap((c) => c.pages())
        .find((p) => p.url() === brand.scheme + '://shell/');
    await expect.poll(() => !!shell(), { timeout: 15000 }).toBe(true);
    await expect(shell().locator('#address')).toBeVisible();
    const command = (a, v) => shell().evaluate(([a, v]) => window.browserUI.run(a, v), [a, v]);
    if (mode === 'seed') {
      const old = await command('about');
      if (old.version !== '0.1.0') throw new Error('Unexpected baseline ' + old.version);
      await command('saveLink', {
        url: 'https://example.org/baseline',
        title: 'Upgrade fixture',
        folder: 'Archive',
      });
    }
    if (mode === 'upgrade') {
      if ((await command('about')).version !== require('../package.json').version)
        throw new Error('The new binary was not installed.');
      const result = await command('bookmarks', { q: 'Upgrade fixture', offset: 0 });
      if (result.rows[0]?.folder !== 'Archive') throw new Error('Previous bookmark missing.');
      const snapshot = await command('state');
      if (snapshot.tabs.length !== 2 || snapshot.tabs.some((t) => t.container !== 'Default'))
        throw new Error('Old tab session did not migrate.');
      await command('deskSave', 'Upgraded workspace');
      if (!(await command('deskList')).some((d) => d.name === 'Upgraded workspace'))
        throw new Error('New workspace storage unavailable.');
    }
    const before = (await command('state')).tabs.length;
    await shell().locator('.strip > button[aria-label="New tab"]').click();
    await expect(shell().locator('.tab')).toHaveCount(before + 1);
    await shell().getByRole('button', { name: 'Close window', exact: true }).click();
    const code = await Promise.race([exit, delay(8000, 'timeout', { ref: false })]);
    if (code !== '0') throw new Error('Unexpected application exit: ' + code);
    console.log('Packaged application opened, created a tab and closed.');
  } finally {
    await browser?.close().catch(() => {});
    if (proc.exitCode === null && !proc.signalCode) proc.kill();
    await Promise.race([exit, delay(3000, undefined, { ref: false })]);
    if (!profile) await rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 250 });
  }
}
verify().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
