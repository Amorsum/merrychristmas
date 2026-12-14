import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
});
const url = process.env.SITE || 'http://127.0.0.1:5738/';
const page = await browser.newPage({ viewport: { width: 1180, height: 820 } });
page.setDefaultTimeout(12000);
const errors = [],
  requests = [];
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') console.log(m.text().slice(0, 350));
});
page.on('pageerror', (e) => {
  console.log(String(e).slice(0, 350), e.stack?.slice(0, 500));
  errors.push(e);
});
page.on('requestfailed',r=>console.log('Failed',r.url(),r.failure()));
page.on('request', (r) => {
  if (r.url().startsWith('http')) requests.push([r.method(), r.url()]);
});
const click = (s) => page.locator(s).first().click();
const capture = async (name) => page.screenshot({ path: '../potato-qa/' + name + '.png' });
const identify = async (name) => {
  await page.waitForSelector('#ornament-image:enabled', { state: 'attached' });
  await page.setInputFiles('#ornament-image', '../potato-qa/' + name + '.jpg');
  await click('#extract');
  await page.waitForFunction(() => !/正在/.test(document.querySelector('#cut-status').textContent), null, {
    timeout: 100000,
  });
  const n = await page.locator('#cut-list button').count();
  console.log(name, n, await page.locator('#cut-status').textContent());
  return n;
};
try {
  await page.goto(url);
  await page.waitForTimeout(2000);
  await capture('desktop');
  await click('#ornaments');
  let n = await identify('street');
  await capture('editor');
  assert.ok(n >= 3);
  for (let i = 1; i < 3; i++) await page.locator('#cut-list button').nth(i).click();
  console.log(await page.locator('#cut-count').textContent());
  await click('[data-tool=erase]');
  await click('#cut-view');
  await click('#undo');
  await click('#accept');
  await page.waitForSelector('#ornaments-dialog', { state: 'hidden' });
  await page.waitForTimeout(700);
  await capture('result');
  await click('#add');
  await page.reload();
  await page.waitForFunction(() => document.getElementById('count').textContent === '65');
  for (let mode of ['heart', 'lake', 'stars', 'orbit', 'tree']) await click('[data-shape=' + mode + ']');
  await click('#wave');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(1100);
  await capture('phone');
  await click('#ornaments');
  for (const name of ['objects', 'team', 'solo', 'dog']) {
    await identify(name);
    if (name === 'objects') {
      await click('[data-tool=point]');
      await click('#cut-view');
      await page.waitForFunction(
        () => !/正在/.test(document.querySelector('#cut-status').textContent),
        null,
        { timeout: 100000 },
      );
      console.log(
        'point',
        await page.locator('#cut-count').textContent(),
        await page.locator('#cut-status').textContent(),
      );
      await capture('mobile-editor');
      assert.ok(await page.locator('#cut-list .active').count());
    }
    await page.keyboard.press('Escape');
  }
  assert.equal(errors.length, 0);
  assert.ok(requests.every(([method, u]) => method === 'GET' && u.startsWith(url)));
  console.log('passed', requests.length, 'GET requests, same host only');
} finally {
  await browser.close();
}
