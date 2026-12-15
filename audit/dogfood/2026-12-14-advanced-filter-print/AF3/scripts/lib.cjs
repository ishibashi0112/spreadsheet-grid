const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:5813/';
async function open(query = 'fail=0', opts = {}) {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: opts.viewport || { width: 1400, height: 900 }, deviceScaleFactor: opts.dsf || 1, ...(opts.context || {}) });
  const page = await context.newPage();
  const logs = [];
  page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
  const t0 = Date.now();
  await page.goto(BASE + '?' + query);
  await page.waitForSelector('.ssg-body-cell', { timeout: 120000 });
  const loadMs = Date.now() - t0;
  return { browser, context, page, logs, loadMs };
}
module.exports = { open, BASE };
