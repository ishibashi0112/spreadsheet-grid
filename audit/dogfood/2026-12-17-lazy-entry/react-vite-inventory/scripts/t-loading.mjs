// 読み込み中のようす: 最初の骨組み / 表ができた後に足した機能が届くまでの操作
import { open, sleep, waitReady, setFlag, markRoot } from './lib.mjs';
import { createRequire } from 'node:module';
const require = createRequire('/home/user/spreadsheet-grid/package.json');
const { chromium } = require('playwright');

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const consoleMsgs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') consoleMsgs.push(`[${m.type()}] ${m.text().slice(0, 300)}`); });
page.on('pageerror', (e) => consoleMsgs.push(`[pageerror] ${e}`));
const DELAY = Number(process.env.DELAY ?? 4000);
// 遅らせる機能のファイル
await page.route(/\/assets\/(dateTimeEditors|find|pagination)-[^/]+\.js$/, async (route) => {
  await sleep(DELAY);
  await route.continue();
});
const t0 = Date.now();
await page.goto('http://127.0.0.1:4301/');
await sleep(1200);
const early = await page.evaluate(() => {
  const root = document.querySelector('.ssg-root');
  return {
    handle: window.__app?.handle() ?? 'null',
    rootClass: root?.className,
    ariaBusy: document.querySelector('[aria-busy]')?.getAttribute('aria-busy') ?? null,
    rows: document.querySelectorAll('.ssg-body-row[data-row-key]').length,
    skeletonRows: document.querySelectorAll('[class*=skeleton]').length,
    text: root?.textContent?.slice(0, 120),
  };
});
console.log('骨組みの間 (1.2s):', JSON.stringify(early));
await page.screenshot({ path: '/tmp/dogfood-lazy/shots/initial-skeleton.png' });
// 骨組みの間にクリックして打つ
await page.mouse.click(400, 300);
await page.keyboard.type('abc');
await waitReady(page, 20000);
console.log('表ができるまで', Date.now() - t0, 'ms');
await sleep(800);
console.log('表ができた後:', JSON.stringify(await page.evaluate(() => ({ active: window.__app.handle().getActiveCell(), editing: !!document.querySelector('.ssg-root input:focus, .ssg-root textarea:focus'), rows: document.querySelectorAll('.ssg-body-row[data-row-key]').length }))));

// 表ができた後に find と pagination を足す。届くまでの間に打ち始める
await markRoot(page, 'm2');
const cell = (rk, ck) => page.locator(`.ssg-body-row[data-row-key="${rk}"] .ssg-body-cell[data-ssg-col-key="${ck}"]`).first();
await cell('SKU-00004', 'supplier').click();
await setFlag(page, 'find', true);
await sleep(300);
const during = await page.evaluate(() => {
  const root = document.querySelector('.ssg-root');
  return { handle: !!window.__app.handle(), mark: root?.getAttribute('data-dogfood-mark'), rootClass: root?.className, ariaBusy: document.querySelector('[aria-busy=true]') ? true : false, rows: document.querySelectorAll('.ssg-body-row[data-row-key]').length };
});
console.log('足した機能が届くまで:', JSON.stringify(during));
await page.screenshot({ path: '/tmp/dogfood-lazy/shots/swap-loading.png' });
await page.keyboard.type('XYZ');
await sleep(200);
const typed = await page.evaluate(() => ({ editorValue: document.activeElement?.value ?? null, activeTag: document.activeElement?.tagName, notice: document.querySelector('[class*=notice]')?.textContent ?? null }));
console.log('届く前に打った:', JSON.stringify(typed));
await page.keyboard.press('Delete');
await sleep(200);
console.log('届く前に Delete:', await page.evaluate(() => window.__app.rows()[3].supplier));
await page.keyboard.press('Control+f');
await sleep(300);
console.log('届く前に Ctrl+F: findbar', await page.evaluate(() => !!document.querySelector('.ssg-find-bar')));
await sleep(DELAY + 1500);
const after = await page.evaluate(() => {
  const root = document.querySelector('.ssg-root');
  return { mark: root?.getAttribute('data-dogfood-mark'), rootClass: root?.className, supplier4: window.__app.rows()[3].supplier, findbar: !!document.querySelector('.ssg-find-bar'), active: window.__app.handle().getActiveCell() };
});
console.log('届いた後:', JSON.stringify(after));
await page.keyboard.press('Escape');
await page.keyboard.type('QQ');
await page.keyboard.press('Enter');
await sleep(500);
console.log('届いた後に打った:', await page.evaluate(() => window.__app.rows()[3].supplier));
console.log('console', consoleMsgs);
await browser.close();
