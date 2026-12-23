import { createRequire } from 'node:module';
const require = createRequire('/home/user/spreadsheet-grid/package.json');
const { chromium } = require('playwright');
const BASE = process.env.BASE ?? 'http://localhost:4302';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
const logs = [];
page.on('console', (m) => { if (!/DevTools|HMR/.test(m.text())) logs.push('[' + m.type() + '] ' + m.text().slice(0, 600)); });
page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
const state = () => page.evaluate(() => ({
  path: location.pathname,
  roots: document.querySelectorAll('.ssg-root').length,
  loading: document.querySelectorAll('.ssg-root--loading').length,
  dataRows: document.querySelectorAll('[data-pane="center"].ssg-body-row:not(.ssg-body-row--placeholder)').length,
  selected: document.querySelectorAll('[aria-selected="true"]').length,
  handle: document.querySelector('[data-testid="handle-arrived"]')?.textContent ?? null,
}));
async function waitTable(label) {
  const t0 = Date.now();
  let first = null;
  for (let i = 0; i < 300; i += 1) {
    const s = await state();
    if (first === null) first = s;
    if (s.roots > 0 && s.loading === 0 && s.dataRows > 0) {
      await page.waitForTimeout(400);
      const ev = await page.evaluate(() => { const e = window.__events ?? []; window.__events = []; return e.map((x) => x.msg); });
      console.log(label, 'first', JSON.stringify(first), 'ready after', Date.now() - t0, 'ms', JSON.stringify(await state()), 'events', JSON.stringify(ev));
      return;
    }
    await page.waitForTimeout(25);
  }
  console.log(label, 'TIMEOUT', JSON.stringify(await state()));
}
await page.goto(BASE + '/');
await page.waitForTimeout(1500);
await page.click('#nav-plain'); await waitTable('->plain');
await page.click('#nav-features'); await waitTable('->features(1st)');
await page.click('#nav-add-later'); await waitTable('->add-later');
await page.click('#nav-features'); await waitTable('->features(2nd)');
await page.goBack(); await waitTable('back->add-later');
await page.goBack(); await waitTable('back->features');
await page.goForward(); await waitTable('fwd->add-later');
await page.click('#nav-plain'); await waitTable('->plain(2nd)');
for (let i = 0; i < 5; i += 1) { await page.click('#nav-features'); await page.waitForTimeout(60); await page.click('#nav-plain'); await page.waitForTimeout(60); }
await waitTable('rapid toggle end ->plain');
await page.reload(); await waitTable('reload plain');
console.log('console:\n  ' + logs.join('\n  '));
await browser.close();
