import { createRequire } from 'node:module';
const require = createRequire('/home/user/spreadsheet-grid/package.json');
const { chromium } = require('playwright');
const BASE = process.env.BASE ?? 'http://localhost:4302';
const KEYS = (process.env.KEYS ?? 'find').split(',');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
const out = [];
await page.addInitScript(() => {
  const orig = console.error;
  window.__stacks = [];
  console.error = function (...a) {
    if (String(a[0]).includes('Cannot update a component')) window.__stacks.push(new Error('trace').stack);
    return orig.apply(this, a);
  };
});
page.on('console', async (m) => {
  if (/DevTools|HMR/.test(m.text())) return;
  const args = [];
  for (const a of m.args()) args.push(String(await a.jsonValue().catch(() => '?')).slice(0, 1500));
  out.push(`[${m.type()}] ${args.join(' || ')}`);
});
page.on('pageerror', (e) => out.push('[pageerror] ' + e.message));
await page.goto(BASE + '/add-later');
await page.waitForSelector('[data-pane="center"].ssg-body-row');
await page.waitForTimeout(1200);
for (const k of KEYS) {
  out.push(`--- toggle ${k}`);
  await page.click(`[data-toggle="${k}"]`);
  await page.waitForTimeout(2500);
}
const overlay = await page.evaluate(() => {
  const p = document.querySelector('nextjs-portal');
  return p?.shadowRoot?.querySelector('[data-issues]')?.textContent ?? p?.shadowRoot?.querySelector('[data-nextjs-toast]')?.textContent ?? '';
});
console.log(out.join('\n'));
console.log('STACKS', (await page.evaluate(() => window.__stacks)).map((x) => x.split('\n').slice(0, 40).join('\n')).join('\n----\n'));
console.log('overlay badge:', overlay);
await browser.close();
