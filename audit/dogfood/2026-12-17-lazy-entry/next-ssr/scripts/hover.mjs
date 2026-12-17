import { createRequire } from 'node:module';
const require = createRequire('/home/user/spreadsheet-grid/package.json');
const { chromium } = require('playwright');
const BASE = process.env.BASE ?? 'http://localhost:4302';
const browser = await chromium.launch();
for (const hover of [false, true]) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.text().slice(0, 200)); });
  await page.goto(BASE + '/plain');
  await page.waitForSelector('[data-pane="center"].ssg-body-row');
  await page.waitForTimeout(800);
  if (hover) { await page.hover('#nav-features'); await page.waitForTimeout(1500); }
  if (hover) await page.click('#nav-features'); else await page.evaluate(() => document.querySelector('#nav-features').click());
  await page.waitForSelector('.ssg-root', { timeout: 10000 });
  const firstLoading = await page.evaluate(() => document.querySelectorAll('.ssg-root--loading').length);
  await page.waitForFunction(() => document.querySelectorAll('.ssg-root').length === 2 && !document.querySelector('.ssg-root--loading'));
  await page.waitForTimeout(500);
  const ev = await page.evaluate(() => (window.__events ?? []).filter((e) => e.msg.startsWith('features:')).map((e) => e.msg));
  const active = await page.evaluate(() => document.querySelectorAll('.ssg-root')[0].querySelectorAll('[aria-selected="true"]').length);
  console.log(hover ? 'hover 後' : 'hover なし', { firstLoading, ev, active, logs });
  await page.close();
}
await browser.close();
