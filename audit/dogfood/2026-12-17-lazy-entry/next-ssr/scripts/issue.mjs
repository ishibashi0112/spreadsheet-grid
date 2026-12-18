import { createRequire } from 'node:module';
const require = createRequire('/home/user/spreadsheet-grid/package.json');
const { chromium } = require('playwright');
const BASE = process.env.BASE ?? 'http://localhost:4302';
const DELAY = Number(process.env.DELAY ?? 0);
const path = process.env.PAGE ?? '/features';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
const logs = [];
page.on('console', (m) => logs.push('[' + m.type() + '] ' + m.text().slice(0, 3000)));
page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
if (DELAY) {
  const html = await (await fetch(BASE + path)).text();
  const initial = new Set([...html.matchAll(/\/_next\/static\/[^"'\s]+?\.js/g)].map((m) => m[0]));
  await page.route(/\/_next\/static\/.*\.js(\?|$)/, async (route) => {
    const u = new URL(route.request().url());
    if (!initial.has(u.pathname)) await new Promise((r) => setTimeout(r, DELAY));
    await route.continue();
  });
}
await page.goto(BASE + path);
await page.waitForTimeout(DELAY + 4000);
const visText = () => page.evaluate(() => {
  const p = document.querySelector('nextjs-portal');
  if (!p?.shadowRoot) return 'no portal';
  const out = [];
  const walk = (n) => { for (const c of n.children) { if (c.tagName === 'STYLE') continue; if (c.children.length === 0 && c.textContent.trim()) out.push(c.textContent.trim()); walk(c); } };
  walk(p.shadowRoot);
  return out.join(' | ');
});
const portalText = await visText();
console.log('portal', portalText);
const btn = page.locator('[data-issues-open]');
console.log('btn count', await btn.count());
if (await btn.count()) {
  await btn.first().click();
  await page.waitForTimeout(1500);
  console.log('ISSUE TEXT:', (await visText()).slice(0, 5000));
}
console.log(logs.join('\n'));
await browser.close();
