import { chromium, devices } from 'playwright-core';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

// Exercise the deployed HTML and CSP without network access or test photos.
const [html, server] = await Promise.all([
  readFile('../server-deploy/index.html', 'utf8'),
  readFile('../server-deploy/merrychristmas.py', 'utf8'),
]);
const policy = server.match(/"Content-Security-Policy", "([^"]+)"/)[1];
const site = 'https://cutout.test/';
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
try {
  for (const mode of ['module', 'classic', 'blocked-import', 'page', 'no-simd', 'network', 'cancel']) {
    const page = await browser.newPage({ ...devices['Pixel 7'] });
    const requests = [],
      errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') console.log(m.text().slice(0, 180));
    });
    await page.addInitScript((mode) => {
      if (mode === 'classic') {
        const NativeWorker = Worker;
        window.Worker = class extends NativeWorker {
          constructor(url, opts) {
            if (opts?.type === 'module') throw new TypeError('Module workers unavailable');
            super(url, opts);
          }
        };
      }
      if (['page', 'cancel', 'no-simd'].includes(mode)) window.Worker = undefined;
      if (mode === 'no-simd') WebAssembly.validate = () => false;
    }, mode);
    await page.route('**/*', async (route) => {
      const request = route.request(),
        url = request.url(),
        path = new URL(url).pathname;
      if (!url.startsWith(site) || request.method() !== 'GET') {
        errors.push(request.method() + ' ' + url);
        return route.abort();
      }
      requests.push(path);
      if (path === '/')
        return route.fulfill({
          body: html,
          contentType: 'text/html; charset=utf-8',
          headers: { 'Content-Security-Policy': policy },
        });
      if (mode === 'network' && path.endsWith('/runtime-0.bin')) return route.abort();
      if (mode === 'blocked-import' && path.endsWith('/ort-wasm-simd-threaded.mjs')) return route.abort();
      if (mode === 'cancel' && path.includes('/runtime-')) return;
      if (!/^\/assets\/v2\/[\w.-]+\.(mjs|bin)$/.test(path)) return route.abort();
      return route.fulfill({
        path: '.' + path,
        contentType: path.endsWith('.mjs') ? 'text/javascript' : 'application/octet-stream',
      });
    });
    await page.goto(site);
    await page.tap('#ornaments');
    const image = await page.evaluate(() => {
      const c = document.createElement('canvas'),
        g = c.getContext('2d');
      c.width = c.height = 440;
      g.fillStyle = 'white';
      g.fillRect(0, 0, 440, 440);
      g.fillStyle = 'red';
      g.beginPath();
      g.arc(220, 220, 130, 0, 2 * Math.PI);
      g.fill();
      return c.toDataURL().split(',')[1];
    });
    await page.setInputFiles('#ornament-image', {
      name: 'circle.png',
      mimeType: 'image/png',
      buffer: Buffer.from(image, 'base64'),
    });
    const canvas = page.locator('#cut-view');
    await canvas.waitFor();
    if (mode === 'classic') {
      const { x, y, width: w, height: h } = await canvas.boundingBox();
      await page.mouse.move(x + w * 0.1, y + h * 0.1);
      await page.mouse.down();
      await page.mouse.move(x + w * 0.9, y + h * 0.9, { steps: 4 });
      await page.mouse.up();
    } else await page.tap('#extract');
    const wait = async () => {
      await page.waitForFunction(() => !document.querySelector('[data-tool=keep]').disabled, null, {
        timeout: 90000,
      });
      return page.textContent('#cut-status');
    };
    if (mode === 'cancel') {
      await page.waitForSelector('iframe', { state: 'attached' });
      await page.tap('#rebox');
      assert.ok(await page.isVisible('#extract'));
    } else {
      const status = await wait();
      console.log(
        mode,
        status,
        requests.filter((p) => p.endsWith('.mjs')),
      );
      if (mode === 'no-simd' || mode === 'network') {
        assert.match(status, mode === 'network' ? /模型下载失败/ : /缺少 AI 计算支持/);
        if (mode === 'no-simd') assert.ok(!requests.some((p) => p.endsWith('/runtime-0.bin')));
        if (mode === 'network') assert.equal(requests.filter((p) => p.endsWith('/runtime-0.bin')).length, 4);
        await page.tap('[data-tool=keep]');
        await canvas.tap();
        assert.ok(await page.isEnabled('#accept'));
      } else {
        assert.match(status, /已自动选中/);
        assert.equal(await page.locator('#cut-list .active').count(), 1);
        assert.equal(
          requests.some((p) => p.includes('segment-classic-')),
          mode !== 'module',
        );
        assert.equal(await page.locator('iframe').count(), mode === 'page' ? 1 : 0);
        if (mode === 'blocked-import') {
          assert.ok(requests.some((p) => p.includes('segment-module-')));
          assert.ok(requests.some((p) => p.endsWith('/ort-wasm-simd-threaded.mjs')));
        }
        if (mode === 'classic' || mode === 'page') {
          await page.tap('[data-tool=point]');
          await canvas.tap();
          assert.match(await wait(), /已自动选中/);
          assert.equal(await page.locator('#cut-list button').count(), 2);
        }
      }
    }
    await page.tap('#cut .utility');
    await page.waitForSelector('iframe', { state: 'detached' });
    assert.deepEqual(errors, []);
    await page.close();
    console.log(mode, 'OK');
  }
} finally {
  await browser.close();
}
