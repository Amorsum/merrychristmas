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
      const canvas = document.createElement('canvas');
      canvas.width = preview.naturalWidth;
      canvas.height = preview.naturalHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(preview, 0, 0);
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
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
  assert.ok(await page.isDisabled('#reset-count'));
  await click('#add');
  assert.equal(await page.textContent('#count'), '65');
  await click('#reset-count');
  assert.equal(await page.textContent('#count'), '64');
  await click('[data-shape=heart]');
  await click('button[data-palette=mint]');
  await click('#zoom-out');
  await click('#settings');
  await click('#batch');
  assert.equal(await page.textContent('#count'), '72');
  await page.tap('#reset-count');
  assert.equal(await page.textContent('#count'), '64');
  assert.ok(await page.isDisabled('#reset-count'));
  assert.equal(await page.getAttribute('[data-shape=heart]', 'aria-pressed'), 'true');
  assert.equal(await page.getAttribute('button[data-palette=mint]', 'aria-pressed'), 'true');
  assert.equal(await zoom(), '90%');
  await page.reload();
  await page.waitForFunction(() => document.querySelector('#scene').width > 300);
  assert.equal(await page.textContent('#count'), '64');
  assert.equal(await page.textContent('#ornament-unit'), '个挂件');
  assert.equal(await src(), first);
  console.log('Count reset preserves shape, palette, zoom and saved image assignments');
  // All slots now use the uploaded cutout. Find a real hit away from its edge.
  await page.waitForTimeout(1400);
  const findOrnament = () =>
    page.evaluate(() => {
      const scene = document.querySelector('#scene');
      function hit(x, y) {
        scene.dispatchEvent(
          new PointerEvent('pointermove', {
            pointerType: 'mouse',
            clientX: x,
            clientY: y,
          }),
        );
        return scene.classList.contains('over-ornament');
      }
      for (let y = 390; y < 600; y += 4) {
        for (let x = 100; x < 290; x += 4) {
          if (hit(x, y) && hit(x - 4, y) && hit(x + 4, y) && hit(x, y - 4) && hit(x, y + 4)) return [x, y];
        }
      }
      throw Error('No image ornament found');
    });
  await page.touchscreen.tap(...(await findOrnament()));
  await page.waitForTimeout(500);
  assert.equal(
    await page.locator('dialog[open]').count(),
    0,
    'Tapping a cutout should swing it without editing',
  );
  const [x, y] = await findOrnament();
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 55, y - 45, { steps: 8 });
  assert.ok(await page.isVisible('#scene.dragging'));
  await page.mouse.up();
  assert.equal(await page.locator('#scene.dragging, dialog[open]').count(), 0);
  console.log('Tree cutout tap and drag stay on the scene');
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
