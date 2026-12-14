import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright-core';

const [, , site, expected] = process.argv;
const browser = await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
try {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const page = await browser.newPage();
    try {
      const response = await page.goto(site, {timeout: 45000});
      assert.equal(response.status(), 200);
      const digest = createHash('sha256').update(await response.body()).digest('hex');
      assert.equal(digest, expected, 'Public page differs from the expected release');
      await page.waitForFunction(() => document.querySelector('#scene')?.width > 350);
      await page.click('#ornaments', {timeout: 10000});
      await page.locator('#ornaments-dialog[open]').waitFor({timeout: 5000});
      console.log('Public HTTPS page, scene and editor OK:', digest);
      break;
    } catch (error) {
      if (attempt === 3) throw error;
      await new Promise(resolve => setTimeout(resolve, 2000));
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
