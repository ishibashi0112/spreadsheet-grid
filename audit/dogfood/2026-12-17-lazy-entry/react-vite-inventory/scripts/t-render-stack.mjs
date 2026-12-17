import { createRequire } from 'node:module';
const require = createRequire('/home/user/spreadsheet-grid/package.json');
const { chromium } = require('playwright');
const key = process.argv[2] ?? 'find';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
await page.addInitScript(() => {
  const orig = console.error;
  window.__errs = [];
  console.error = (...a) => { window.__errs.push(String(a[0]).slice(0, 120) + '\n' + new Error().stack); return orig.apply(console, a); };
});
await page.goto('http://127.0.0.1:4301/');
await page.waitForFunction(() => window.__app?.handle() != null);
await page.waitForTimeout(1500);
await page.evaluate((k) => window.__app.setFlag(k, true), key);
await page.waitForTimeout(3000);
console.log((await page.evaluate(() => window.__errs)).join('\n=====\n').replace(/http:\/\/127.0.0.1:4301/g, ''));
await browser.close();
