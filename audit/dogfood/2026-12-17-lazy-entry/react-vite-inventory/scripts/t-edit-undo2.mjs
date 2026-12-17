// 履歴が消える条件を分ける: loading を入れて外すだけ / loading の間に確定 / 機能の差し込みだけ
import { sleep, waitReady, setFlag } from './lib.mjs';
import { createRequire } from 'node:module';
const require = createRequire('/home/user/spreadsheet-grid/package.json');
const { chromium } = require('playwright');
const variant = process.argv[2];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
await page.route(/\/assets\/(totalRow)-[^/]+\.js$/, async (route) => { await sleep(3000); await route.continue(); });
await page.goto('http://127.0.0.1:4301/');
await waitReady(page, 30000);
await sleep(1000);
const cell = (rk, ck) => page.locator(`.ssg-body-row[data-row-key="${rk}"] .ssg-body-cell[data-ssg-col-key="${ck}"]`).first();
await cell('SKU-00003', 'supplier').dblclick();
await page.keyboard.press('Control+a'); await page.keyboard.type('先の編集'); await page.keyboard.press('Enter');
await sleep(400);
const cu = () => page.evaluate(() => window.__app.handle().canUndo());
console.log('先の編集の後 canUndo', await cu());
if (variant === 'loading-only') {
  await setFlag(page, 'loadingProp', true); await sleep(800); console.log('loading 中 canUndo', await cu());
  await setFlag(page, 'loadingProp', false); await sleep(800);
} else if (variant === 'loading-edit-open') {
  // エディタを開いて打ちかけ → loading → Escape で取り消す
  await cell('SKU-00007', 'name').dblclick(); await page.keyboard.type('x');
  await setFlag(page, 'loadingProp', true); await sleep(800);
  await page.keyboard.press('Escape'); await sleep(300);
  console.log('Escape 後 canUndo', await cu());
  await setFlag(page, 'loadingProp', false); await sleep(800);
} else if (variant === 'loading-commit') {
  await cell('SKU-00007', 'name').dblclick(); await page.keyboard.type('x');
  await setFlag(page, 'loadingProp', true); await sleep(800);
  await page.keyboard.press('Enter'); await sleep(300);
  console.log('確定後(loading 中) canUndo', await cu());
  await setFlag(page, 'loadingProp', false); await sleep(800);
} else if (variant === 'swap-commit') {
  await cell('SKU-00007', 'name').dblclick(); await page.keyboard.type('x');
  await setFlag(page, 'totalRow', true); await sleep(800);
  await page.keyboard.press('Enter'); await sleep(300);
  console.log('確定後(届く前) canUndo', await cu());
  await sleep(3500);
} else if (variant === 'swap-only') {
  await setFlag(page, 'totalRow', true); await sleep(800);
  console.log('届く前 canUndo', await cu());
  await sleep(3500);
}
console.log(variant, '最後 canUndo', await cu(), 'name7', await page.evaluate(() => window.__app.rows()[6].name));
await browser.close();
