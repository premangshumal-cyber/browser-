const { _electron, expect } = require('@playwright/test');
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
module.exports = { launch, findPage, state };
