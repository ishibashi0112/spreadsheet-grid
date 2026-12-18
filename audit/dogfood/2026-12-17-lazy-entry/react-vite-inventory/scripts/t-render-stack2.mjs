import { createRequire } from 'node:module';
const require = createRequire('/home/user/spreadsheet-grid/package.json');
const { chromium } = require('playwright');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
await page.addInitScript(() => {
  const orig = console.error;
  window.__errs = [];
  console.error = (...a) => { window.__errs.push(String(a[0]).slice(0, 60) + ' @' + Math.round(performance.now()) + '\n' + new Error().stack.split('\n').slice(3, 12).join('\n')); return orig.apply(console, a); };
});
await page.goto('http://127.0.0.1:4301/' + process.argv[2]);
await page.waitForFunction(() => window.__app?.handle() != null, null, { timeout: 60000 });
await page.waitForTimeout(3000);
console.log((await page.evaluate(() => window.__errs)).join('\n=====\n').replace(/http:\/\/127.0.0.1:4301/g, '').replace(/\?v=\w+/g, ''));
await browser.close();
