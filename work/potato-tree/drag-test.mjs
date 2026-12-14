import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
});
const errors = [];
try {
  for (const phone of [false, true]) {
    const name = phone ? 'touch' : 'mouse';
    const page = await browser.newPage({
      viewport: phone ? { width: 390, height: 844 } : { width: 1180, height: 820 },
      hasTouch: phone,
      isMobile: phone,
    });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(process.env.SITE || 'http://127.0.0.1:5738/', { timeout: 60000 });
    await page.waitForFunction(() => document.getElementById('scene').width > 350);
    const shot = async (label, ms = 300) => {
      await page.waitForTimeout(ms);
      await page.screenshot({ path: '../potato-qa/' + name + '-' + label + '.png' });
    };
    await shot('idle', 1600);
    if (!phone) {
      await page.mouse.move(471, 678);
      await page.mouse.down();
      await page.mouse.move(317, 520, { steps: 16 });
      await shot('pull');
      await page.keyboard.press('Escape');
      await shot('swing', 435);
      await page.mouse.up();
    } else {
      const cdp = await page.context().newCDPSession(page);
      const touch = (type, x, y) =>
        cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x ? [{ x, y, id: 1 }] : [] });
      await touch('touchStart', 125, 630);
      for (let i = 1; i <= 11; i++) await touch('touchMove', 125 - i * 8, 630 - i * 12);
      await shot('pull');
      await touch('touchCancel');
      await shot('swing', 480);
    }
    await shot('settle', 3600);
    await page.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
