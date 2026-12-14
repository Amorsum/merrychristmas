import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
});
const url = process.env.SITE || 'http://127.0.0.1:5738/';
const failures = [];
try {
  for (const mode of ['desktop', 'mobile', 'offline']) {
    const mobile = mode === 'mobile';
    const page = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1240, height: 830 },
      isMobile: mobile,
      hasTouch: mobile,
    });
    page.setDefaultTimeout(30000);
    await page.addInitScript(() => {
      window.starts = [];
      window.stops = 0;
      const start = AudioBufferSourceNode.prototype.start,
        stop = AudioBufferSourceNode.prototype.stop;
      AudioBufferSourceNode.prototype.start = function (...args) {
        window.activeTrack = this;
        window.starts.push({
          begin: this.context.currentTime,
          offset: args[1],
          loop: this.loop,
          length: this.buffer.duration,
        });
        return start.apply(this, args);
      };
      AudioBufferSourceNode.prototype.stop = function (...args) {
        window.stops++;
        return stop.apply(this, args);
      };
    });
    page.on('pageerror', (e) => {
      failures.push(e.message);
      console.log(e.message);
    });
    page.on('request', (r) => {
      if (r.url().startsWith('http') && (r.method() !== 'GET' || !r.url().startsWith(url)))
        failures.push(r.url());
    });
    await page.goto(
      mode === 'offline' ? pathToFileURL(resolve('../../outputs/potato-tree.html')).href : url,
      { timeout: 90000 },
    );
    await page.waitForFunction(() => document.querySelector('#scene').width > 350);
    const shot = async (name) =>
      page.screenshot({ path: '../potato-qa/holiday-' + mode + '-' + name + '.png' });
    await page.waitForTimeout(800);
    assert.equal(await page.title(), 'Amorsum 圣诞工坊 · Merry Christmas');
    await shot('start');
    await page.click('#sound');
    await page.waitForFunction(() => window.starts.length === 1, null, { timeout: 60000 });
    await page.waitForFunction(() => window.activeTrack.context.currentTime - window.starts[0].begin > 0.76);
    await page.click('#sound');
    await page.click('#sound');
    await page.waitForFunction(() => window.starts.length === 2);
    const result = await page.evaluate(() => ({ start: window.starts, stop: window.stops }));
    console.log(mode, 'BGM', result);
    assert.ok(
      result.start[0].loop &&
        result.start[0].length > 130 &&
        result.start[1].offset > 0.48 &&
        result.stop === 1,
    );
    await page.click('#sound');
    await page.click('#settings');
    await page.selectOption('#weather', 'off');
    await page.keyboard.press('Escape');
    await shot('off');
    await page.click('#settings');
    await page.selectOption('#weather', 'full');
    await page.keyboard.press('Escape');
    await shot('full');
    if (mode === 'offline') {
      await page.close();
      continue;
    }
    if (mobile) {
      await page.click('#settings');
      await page.setInputFiles('#artwork', '../potato-qa/street.jpg');
    } else {
      await page.click('#ornaments');
      await page.setInputFiles('#ornament-image', '../potato-qa/street.jpg');
    }
    await page.waitForSelector('#cut-view');
    const cdp = await page.context().newCDPSession(page);
    async function box(x, y, x2, y2, label) {
      const r = await page.locator('#cut-view').boundingBox();
      const point = (u, v) => ({ x: r.x + u * r.width, y: r.y + v * r.height });
      const start = point(x, y),
        end = point(x2, y2);
      if (mobile) {
        const dispatch = (type, points) =>
          cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
        await dispatch('touchStart', [start]);
        await dispatch('touchMove', [end]);
        await page.waitForTimeout(100);
        await shot('frame');
        await dispatch('touchEnd', []);
      } else {
        await page.mouse.move(start.x, start.y);
        await page.mouse.down();
        await page.mouse.move(end.x, end.y, { steps: 8 });
        await shot('frame');
        await page.mouse.up();
      }
      await page.waitForFunction(
        () =>
          !document.querySelector('#accept').disabled &&
          document.querySelector('#cut-status').textContent.includes('自动选中'),
        null,
        { timeout: 120000 },
      );
      console.log(label, await page.textContent('#cut-count'));
      await shot(label);
    }
    await box(0.045, 0.31, 0.31, 0.86, 'first');
    await page.click('#rebox');
    await box(0.3, 0.86, 0.047, 0.3, 'reverse');
    assert.match(await page.textContent('#cut-count'), /已选 1/);
    await page.click('#more-box');
    await box(0.272, 0.33, 0.49, 0.83, 'second');
    assert.match(await page.textContent('#cut-count'), /已选 2.*32、32/);
    await page.click('#accept');
    await page.waitForSelector('#cut', { state: 'hidden' });
    await page.waitForTimeout(1100);
    await shot('tree');
    await page.close();
  }
  assert.deepEqual(failures, []);
} finally {
  await browser.close();
}
