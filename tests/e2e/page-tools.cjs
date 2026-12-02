const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const { expect } = require('@playwright/test');
const { launch, findPage } = require('../electron-fixture.cjs');
const brand = require('../../src/shared/brand.json');
test(
  'controls a playing video and honours background-tab capture status',
  { timeout: 90000 },
  async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'rill-media-'));
    const server = http.createServer((_req, res) => {
      res.setHeader('Content-Type', 'text/html');
      res.end('<title>Test video</title><video muted autoplay></video>');
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    let app;
    try {
      app = await launch(dir);
      const shell = await findPage(app, brand.scheme + '://shell/'),
        url = 'http://127.0.0.1:' + server.address().port + '/';
      const cmd = (a, v) => shell.evaluate(([a, v]) => window.browserUI.run(a, v), [a, v]);
      await cmd('savePref', { key: 'httpsOnly', value: false });
      await cmd('navigate', url);
      const page = await findPage(app, url);
      // One second of 32 × 24 blue VP8 video generated from an FFmpeg colour source.
      await page.locator('video').evaluate(async (v, bytes) => {
        v.src = 'data:video/webm;base64,' + bytes;
        v.loop = true;
        await v.play();
      }, 'GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAAJNEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHdTbuMU6uEElTDZ1OsggEqTbuMU6uEHFO7a1OsggI37AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmtyrXsYMPQkB7qYRUZXN0TYCMTGF2ZjYxLjcuMTAzV0GMTGF2ZjYxLjcuMTAzRImIQI9AAAAAAAAWVK5ryK4BAAAAAAAAP9eBAXPFiCzYM5CR7Q0OnIEAIrWcg3VuZIiBAIaFVl9WUDiDgQEj44OEDuaygOCQsIEguoEYmoECVbCEVbmBARJUw2f7c3OfY8CAZ8iZRaOHRU5DT0RFUkSHjExhdmY2MS43LjEwM3Nz1mPAi2PFiCzYM5CR7Q0OZ8ihRaOHRU5DT0RFUkSHlExhdmM2MS4xOS4xMDEgbGlidnB4Z8ihRaOIRFVSQVRJT05Eh5MwMDowMDowMS4wMDAwMDAwMDAAH0O2dUCH54EAo72BAACA0AIAnQEqIAAYAABHCIWFiIWEiAICAnWqA/gCCCEIPQD+/00S//xYV/FhX8WFf/FhX/z8zu3F/OYAo5WBAPoAsQEABRCsABgAGFgv9AAIcACjlYEB9ACxAQAFEKwAGAAYWC/0AAhwAKOVgQLuALEBAAUQrAAYABhYL/QACHAAHFO7a5G7j7OBALeK94EB8YIBqvCBAw==');
      await cmd('video', 1.5);
      assert.equal(await page.locator('video').evaluate((v) => v.playbackRate), 1.5);
      if (await page.evaluate(() => document.pictureInPictureEnabled)) {
        await cmd('video', 0);
        assert.equal(await page.evaluate(() => document.pictureInPictureElement?.tagName), 'VIDEO');
        await cmd('video', 0);
      }
      await page.locator('video').evaluate((v) => {
        v.pause();
        v.autoplay = false;
        v.removeAttribute('src');
        v.load();
      });
      const resource = url + 'background';
      await cmd('new');
      await cmd('navigate', resource);
      await findPage(app, resource);
      const active = (await cmd('state')).active;
      await cmd('new');
      await cmd('navigate', brand.scheme + '://performance/');
      const manager = await findPage(app, brand.scheme + '://performance/');
      await expect(manager.getByText(resource, { exact: true })).toBeVisible();
      const diagnostics = (await cmd('tabMetrics')).find((t) => t.id === active);
      const captured = await app.evaluate(
        ({ webContents }, url) =>
          webContents
            .getAllWebContents()
            .find((w) => w.getURL() === url)
            .isBeingCaptured(),
        resource,
      );
      if (captured) {
        assert.equal(diagnostics.retained, 'Capture in progress');
        await assert.rejects(cmd('sleepTab', active), /Capture in progress/);
      } else {
        await manager.getByLabel('Refresh tab metrics').click();
        await manager
          .locator('.row')
          .filter({ has: manager.getByText(resource, { exact: true }) })
          .getByLabel('Sleep Test video')
          .click();
        assert.equal((await cmd('tabMetrics')).find((t) => t.id === active).retained, 'Sleeping');
      }
      await cmd('switch', active);
      await findPage(app, resource);
      assert.equal((await cmd('state')).tabs.find((t) => t.id === active).discarded, false);
    } finally {
      await app?.close();
      server.closeAllConnections();
      await new Promise((r) => server.close(r));
      await fs.rm(dir, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 });
    }
  },
);
