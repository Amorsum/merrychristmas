import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const p = await browser.newPage({ viewport: { width: 1180, height: 820 } });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await p.goto(process.env.SITE || 'http://127.0.0.1:5738/', { timeout: 45000 });
  await p.waitForFunction(() => document.getElementById('scene').width > 400);
  async function capture(n, ms = 500) {
    await p.waitForTimeout(ms);
    await p.screenshot({ path: '../potato-qa/line-' + n + '.png' });
  }
  await capture('64', 1000);
  await p.mouse.move(695, 683);
  await p.mouse.down();
  await p.mouse.move(762, 622, { steps: 7 });
  await capture('pull', 220);
  await p.mouse.up();
  await p.setViewportSize({ width: 390, height: 844 });
  await capture('phone', 800);
  await p.evaluate(() => {
    for (let i = 0; i < 8; i++) document.querySelector('#batch').click();
  });
  await capture('128', 1300);
  for (const mode of ['heart', 'stars', 'lake', 'orbit', 'tree']) await p.click('[data-shape=' + mode + ']');
  await p.click('[data-palette=mint]');
  await p.waitForTimeout(800);
  await p.mouse.move(45, 480);
  await p.mouse.down();
  await p.mouse.move(252, 530, { steps: 5 });
  await p.mouse.up();
  await capture('rotated');
  assert.equal(await p.textContent('#count'), '128');
  console.log('errors', errors);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
