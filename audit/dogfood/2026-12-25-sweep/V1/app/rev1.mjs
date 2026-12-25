// 範囲を選んだ状態で、範囲の外のセルを右クリック → 「選択範囲の変更を取り消す」が何に効くか
import { start, done, log, cell, ms, FW } from './h.mjs';
const { page, errs, close } = await start();
await page.evaluate(() => { const rows = Array.from({ length: 8 }, (_, i) => ({ id: i + 1, name: 'n' + (i + 1), qty: i }));
  window.mount('g', { rows, rowKeyGetter: (r) => r.id, trackChanges: true, enableContextMenu: 'standard', columns: [{ key: 'name', title: '名前', width: 160, editable: true }, { key: 'qty', title: '数', width: 100, editable: true }] }); });
await ms(page, 200);
for (const [r, t] of [[0, 'AAA'], [1, 'BBB'], [6, 'ZZZ']]) { await cell(page, r, 'name').click(); await page.keyboard.type(t); await page.keyboard.press('Enter'); await ms(page, 80); }
// 1〜2 行目を選ぶ
await cell(page, 0, 'name').click(); await cell(page, 1, 'name').click({ modifiers: ['Shift'] }); await ms(page, 100);
log('選択', await page.evaluate(() => window.grids.g.h.getSelection()));
await cell(page, 6, 'name').click({ button: 'right' }); await ms(page, 250);
log('右クリックの後の選択', await page.evaluate(() => window.grids.g.h.getSelection()));
const labels = await page.locator('.ssg-menu-panel [role=menuitem]').allTextContents(); log(labels.join(' | '));
const it = page.locator('.ssg-menu-panel [role=menuitem]', { hasText: '選択範囲の変更を取り消す' });
if (await it.count()) { await it.click(); await ms(page, 200); }
log('名前', await page.evaluate(() => window.grids.g.rowsNow.map((r) => r.name)), errs);
await close(); await done();