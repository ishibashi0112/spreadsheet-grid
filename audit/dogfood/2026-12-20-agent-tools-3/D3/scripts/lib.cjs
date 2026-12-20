// Playwright の共通の手順(ページを開き、道具とハンドルが出るまで待つ)
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:5313';
async function open(path = '/lite', { viewport } = {}) {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: viewport || { width: 1400, height: 1000 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const logs = [];
  page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
  await page.goto(BASE + path, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.agentTools && window.grid, null, { timeout: 30000 });
  await page.waitForTimeout(300);
  const exec = (name, input, table) =>
    page.evaluate(([n, i, t]) => (t ? window.tables[t].agentTools : window.agentTools).execute(n, i), [name, input, table]);
  const h = (fn, arg) => page.evaluate(fn, arg);
  const show = (label, v) => console.log(`--- ${label}\n${typeof v === 'string' ? v : JSON.stringify(v)}`.slice(0, 2500));
  const clean = () => logs.filter((l) => !l.includes('[HMR]') && !l.includes('React DevTools') && !l.includes('[Fast Refresh]'));
  return { browser, context, page, logs, exec, h, show, clean };
}
module.exports = { open, BASE };