// 絞り込みで 1 行だけの表で、その行の値を変えて 0 行にする → アクティブセルと選択
import { start, done, log, cell, ms, FW } from './h.mjs';
for (const [name, group, how] of [['平ら・貼り付け', false, 'paste'], ['グループ・貼り付け', true, 'paste'], ['グループ・行を選んで貼り付け', true, 'rowpaste'], ['グループ・打つ', true, 'type'], ['グループ・Delete', true, 'del'], ['グループ・外から消す', true, 'ext']]) {
  const { page, errs, close } = await start();
  await page.evaluate((group) => { const rows = Array.from({ length: 8 }, (_, i) => ({ id: i + 1, name: 'n' + (i + 1), qty: i, cat: i % 2 ? 'A' : 'B' }));
    window.mount('g', { rows, rowKeyGetter: (r) => r.id, columns: [{ key: 'name', title: '名前', width: 160, editable: true, filterType: 'text' }, { key: 'qty', title: '数', width: 100, editable: true }, { key: 'cat', title: '分類', width: 90, rowGroup: group }] }); navigator.clipboard.writeText('zz'); }, group);
  await ms(page, 200);
  await page.evaluate(() => window.grids.g.h.applyState({ filters: { columnFilters: { name: { kind: 'text', value: 'n1', mode: 'equals' } } } })); await ms(page, 200);
  await cell(page, group ? 1 : 0, 'name').click(); await ms(page, 100);
  if (how === 'rowpaste') { await page.keyboard.press('Shift+Space'); }
  if (how === 'ext') await page.evaluate(() => window.grids.g.setRows((p) => p.filter((r) => r.id !== 1)));
  else if (how === 'type') { await page.keyboard.type('zz'); await page.keyboard.press('Enter'); }
  else if (how === 'del') await page.keyboard.press('Delete');
  else await page.keyboard.press('Control+v');
  await ms(page, 300);
  const st = () => page.evaluate(() => { const h = window.grids.g.h; return [h.getActiveCell(), JSON.stringify(h.getSelection()), h.getRowCounts().shown, h.getSelectedRows?.()?.length]; });
  const a = await st();
  for (const k of ['ArrowDown', 'Delete', 'F2', 'x', 'Escape', 'Control+c', 'Control+a', 'Control+v', 'Shift+F10', 'Escape', 'Tab']) await page.keyboard.press(k);
  await ms(page, 100); const b = await st();
  await page.evaluate(() => window.grids.g.h.applyState({ filters: { columnFilters: {} } })); await ms(page, 200);
  log(name, { a, b, c: await st(), rows: await page.evaluate(() => window.grids.g.rowsNow.map((r) => r.name + ':' + r.qty).join(' ')), errs }); await close();
}
await done();