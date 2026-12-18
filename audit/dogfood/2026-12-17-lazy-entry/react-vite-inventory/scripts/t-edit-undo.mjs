// 読み込み中(機能が届くまで / loading prop)に確定した編集は元に戻せるか
import { sleep, waitReady, setFlag } from './lib.mjs';
import { createRequire } from 'node:module';
const require = createRequire('/home/user/spreadsheet-grid/package.json');
const { chromium } = require('playwright');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const consoleMsgs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') consoleMsgs.push(`[${m.type()}] ${m.text().slice(0, 300)}`); });
const mode = process.argv[2] ?? 'swap'; // swap | loading
await page.route(/\/assets\/(totalRow)-[^/]+\.js$/, async (route) => { await sleep(3000); await route.continue(); });
await page.goto('http://127.0.0.1:4301/');
await waitReady(page, 30000);
await sleep(1000);
const cell = (rk, ck) => page.locator(`.ssg-body-row[data-row-key="${rk}"] .ssg-body-cell[data-ssg-col-key="${ck}"]`).first();
// 先に 1 回編集して履歴を作る
await cell('SKU-00003', 'supplier').dblclick();
await page.keyboard.press('Control+a'); await page.keyboard.type('先の編集'); await page.keyboard.press('Enter');
await sleep(400);
await cell('SKU-00007', 'name').dblclick();
await sleep(200);
await page.keyboard.type('-打ちかけ');
await setFlag(page, mode === 'swap' ? 'totalRow' : 'loadingProp', true);
await sleep(500);
await page.keyboard.press('Enter');
await sleep(300);
console.log('確定直後 name7:', await page.evaluate(() => window.__app.rows()[6].name));
if (mode === 'loading') await setFlag(page, 'loadingProp', false);
await sleep(3500);
const r = await page.evaluate(async () => {
  const h = window.__app.handle();
  const out = { canUndo: h.canUndo() };
  h.undo(); await new Promise((r) => setTimeout(r, 300));
  out.afterUndo1 = { name7: window.__app.rows()[6].name, supplier3: window.__app.rows()[2].supplier };
  h.undo(); await new Promise((r) => setTimeout(r, 300));
  out.afterUndo2 = { name7: window.__app.rows()[6].name, supplier3: window.__app.rows()[2].supplier };
  return out;
});
console.log(mode, JSON.stringify(r));
console.log('console', consoleMsgs);
await browser.close();
