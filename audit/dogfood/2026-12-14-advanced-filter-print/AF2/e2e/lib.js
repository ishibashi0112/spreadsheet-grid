const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:3812';
async function open(path = '/', opts = {}) {
  const browser = opts.browser || (await chromium.launch());
  const context = await browser.newContext({ viewport: { width: 1360, height: 860 }, deviceScaleFactor: 1, ...(opts.context || {}) });
  if (opts.init) await context.addInitScript(opts.init);
  await context.addInitScript(() => { window.__af2NoRandomFail = true; });
  const page = await context.newPage();
  const logs = [];
  page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
  await page.goto(BASE + path, { waitUntil: 'networkidle' });
  return { browser, context, page, logs };
}
async function waitRows(page) {
  await page.waitForFunction(() => document.querySelectorAll('.ssg-body-row').length > 5 && window.__af2 && window.__af2.rows().length > 0, null, { timeout: 60000 });
}
module.exports = { open, waitRows, BASE };
