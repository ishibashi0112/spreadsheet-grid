// 最初から trackChanges と newRow を使う表: 効くか・警告
import { open, sleep, waitReady } from './lib.mjs';
const { browser, page, consoleMsgs } = await open(process.argv[2] ?? '?on=trackChanges,newRow&rows=200');
await waitReady(page, 60000);
await sleep(1500);
const cell = (rk, ck) => page.locator(`.ssg-body-row[data-row-key="${rk}"] .ssg-body-cell[data-ssg-col-key="${ck}"]`).first();
await cell('SKU-00002', 'supplier').dblclick();
await page.keyboard.press('Control+a'); await page.keyboard.type('変更'); await page.keyboard.press('Enter');
await sleep(800);
console.log(JSON.stringify(await page.evaluate(() => ({ unsaved: document.querySelectorAll('.ssg-unsaved-mark').length, changes: window.__app.handle().getChanges().rowCount, newRow: document.querySelectorAll('[data-ssg-new-row]').length, focusNewRow: window.__app.handle().focusNewRow(), log: window.__app.log.filter((l) => l.startsWith('changes')) }))));
console.log('console', consoleMsgs.map((m) => m.slice(0, 120)));
await browser.close();
