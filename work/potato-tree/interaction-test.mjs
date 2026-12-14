import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(process.env.SITE || 'http://127.0.0.1:5738/');
  await page.waitForFunction(() => document.querySelector('#scene').width > 300);
  const click = (selector) => page.click(selector);
  const zoom = () => page.textContent('#zoom-reset');
  const cdp = await page.context().newCDPSession(page);
  const pinch = (type, gap) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: gap
        ? [
            { x: 195 - gap, y: 400 },
            { x: 195 + gap, y: 400 },
          ]
        : [],
    });
  await pinch('touchStart', 50);
  await pinch('touchMove', 75);
  await pinch('touchEnd');
  assert.equal(await zoom(), '150%');
  await click('#zoom-reset');
  await click('#zoom-out');
  assert.equal(await zoom(), '90%');
  await page.mouse.move(195, 400);
  await page.mouse.wheel(0, -120);
  await page.waitForFunction(() => parseInt(document.querySelector('#zoom-reset').textContent) > 100);
  await page.press('#scene', '0');
  assert.equal(await zoom(), '100%');

  await click('#capture');
  await page.waitForSelector('#capture-download[href]');
  const photo = () =>
    page.evaluate(async () => {
      const preview = document.querySelector('#capture-image');
      await preview.decode();
      if (preview.src !== document.querySelector('#capture-download').href) throw Error('Preview mismatch');
      const data = await (await fetch(preview.src)).arrayBuffer();
      return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data)));
    });
  const clean = await photo();
  assert.equal(await page.isChecked('#watermark'), false);
  await click('#watermark');
  await page.waitForSelector('#capture-download[href]');
  assert.notDeepEqual(await photo(), clean);
  await click('#watermark');
  assert.deepEqual(await photo(), clean);
  await page.keyboard.press('Escape');
  console.log('Pinch, wheel, zoom controls and clean/marked PNG variants OK');

  await click('#ornaments');
  const sample = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 750;
    canvas.height = 450;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'red';
    ctx.fillRect(0, 0, 375, 450);
    ctx.fillStyle = 'blue';
    ctx.fillRect(375, 0, 375, 450);
    return canvas.toDataURL().split(',')[1];
  });
  await page.setInputFiles('#ornament-image', {
    name: 'colors.png',
    mimeType: 'image/png',
    buffer: Buffer.from(sample, 'base64'),
  });
  await click('#original');
  await click('.ornament-tile:has(img)');
  await page.waitForSelector('#cut[open]');
  assert.equal(await page.locator('#cut-view').evaluate((c) => c.width), 750);
  // Exercise the brush fallback without needing a model download.
  await page.route('**/assets/v2/*', (route) => route.abort());
  async function paint(side) {
    await click('#extract');
    await click('[data-tool=keep]:enabled');
    const rect = await page.locator('#cut-view').boundingBox();
    await page.mouse.click(rect.x + rect.width * side, rect.y + rect.height / 2);
    await click('#accept');
    await page.waitForSelector('#ornament-edit:enabled');
  }
  await paint(0.25);
  const src = () => page.getAttribute('.ornament-tile img', 'src');
  const first = await src();
  await click('#ornament-apply');
  await page.reload();
  await page.waitForFunction(() => document.querySelector('#scene').width > 300);
  await click('#ornaments');
  await click('#ornament-edit');
  await page.waitForSelector('#cut[open]');
  assert.match(await page.textContent('#cut-status'), /恢复上次选区/);
  await click('#rebox');
  await paint(0.75);
  assert.notEqual(await src(), first);
  assert.equal(await page.locator('.ornament-tile img').count(), 1);
  await click('#ornament-edit');
  await page.waitForSelector('#cut[open]');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#ornament-edit:enabled');
  assert.equal(await page.locator('.ornament-tile img').count(), 1);
  assert.deepEqual(errors, []);
  console.log('Reopen original, restore saved mask, change subject and cancel OK');
} finally {
  await browser.close();
}
