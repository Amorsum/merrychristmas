import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
});
const url = process.env.SITE || 'http://127.0.0.1:5738/';
const errors = [];
try {
  for (const target of [url, pathToFileURL(resolve('../../outputs/potato-tree.html')).href]) {
    const page = await browser.newPage({ viewport: { width: 1180, height: 820 } });
    page.setDefaultTimeout(12000);
    page.on('pageerror', (e) => {
      console.log(String(e).slice(0, 350), e.stack?.slice(0, 500));
      errors.push(e);
    });
    const click = (s) => page.locator(s).first().click();
    await page.goto(target);
    await page.waitForTimeout(1500);
    await page.mouse.move(627, 654);
    await page.mouse.down();
    await page.mouse.move(682, 642, { steps: 10 });
    await page.mouse.up();
    await click('#notes');
    await page.fill('#note-text', '节日快乐');
    await click('#note-form button');
    await click('#settings');
    await page.setInputFiles('#artwork', '../potato-qa/dog.jpg');
    await click('#original');
    await click('#ornaments');
    const data = await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 110;
      c.height = 120;
      let g = c.getContext('2d');
      g.fillStyle = 'red';
      g.fillRect(10, 10, 80, 80);
      g.clearRect(42, 42, 10, 10);
      return c.toDataURL();
    });
    await page.setInputFiles('#ornament-image', {
      name: 'red.png',
      mimeType: 'image/png',
      buffer: Buffer.from(data.split(',')[1], 'base64'),
    });
    await page.waitForSelector('#original');
    if (target === url) {
      await page.route('**/segment-*.mjs', (route) => route.abort());
      await click('#extract');
      await page.waitForFunction(() =>
        document.querySelector('#cut-status').textContent.includes('暂不可用'),
      );
      await click('[data-tool=keep]');
      await click('#cut-view');
      await page.waitForFunction(() => !document.querySelector('#accept').disabled);
    } else assert.equal(await page.isVisible('#extract'), false);
    await click('#original');
    await page.waitForSelector('.ornament-tile img');
    await click('[value=one]');
    await page.selectOption('#ornament-slot', '7');
    await click('#ornament-apply');
    await click('#ornaments');
    await click('#ornament-apply');
    await page.keyboard.press('Escape');
    for (let i = 0; i < 8; i++) {
      await click('#settings');
      await click('#batch');
    }
    await click('#wave');
    await page.waitForTimeout(650);
    assert.equal(await page.locator('#count').textContent(), '128');
    await page.screenshot({ path: '../potato-qa/full.png' });
    await click('#reset');
    await click('#capture');
    await page.waitForSelector('#capture-image[src]');
    await page.keyboard.press('Escape');
    await page.reload();
    await page.waitForTimeout(1000);
    await click('#ornaments');
    await page.waitForSelector('.ornament-tile img');
    assert.equal(await page.locator('#count').textContent(), '64');
    console.log(
      target.slice(0, 20),
      'drag, note, original photo, transparent image, count, export and storage OK',
    );
    await page.close();
  }
  assert.equal(errors.length, 0);
} finally {
  await browser.close();
}
