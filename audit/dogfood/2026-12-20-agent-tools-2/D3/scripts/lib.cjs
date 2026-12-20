const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:5303';
async function open(path = '/', { init, viewport } = {}) {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: viewport || { width: 1400, height: 900 }, deviceScaleFactor: 1 });
  if (init) await context.addInitScript(init);
  const page = await context.newPage();
  const logs = [];
  page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
  await page.goto(BASE + path, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.agentTools && window.gridHandle, null, { timeout: 30000 });
  const exec = (name, input) => page.evaluate(([n, i]) => window.agentTools.execute(n, i), [name, input]);
  const h = (fn, ...args) => page.evaluate(fn, ...args);
  return { browser, context, page, logs, exec, h };
}
const j = (v) => JSON.stringify(v, null, 1);
module.exports = { open, j, BASE };