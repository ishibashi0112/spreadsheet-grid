// /lite(メモと右クリックの部品なし)の点検
const { open } = require('./lib.cjs');
(async () => {
  const { browser, page, exec, h, show, clean } = await open('/lite');
  show('tools', await h(() => window.agentTools.definitions.map((d) => d.name)));
  show('caps', await h(() => window.grid.getCapabilities()));
  const gv = await exec('lite_get_view', {});
  show('get_view.features', gv.features);
  show('get_view.editableColumns', gv.editableColumns);
  show('set_notes', await exec('lite_set_notes', { notes: [{ rowKey: 1, column: 'note', text: 'AI のメモ' }] }));
  show('handle getCellNotes', await h(() => window.grid.getCellNotes()));
  show('handle setCellNotes', await h(() => window.grid.setCellNotes([{ rowKey: 1, columnKey: 'note', text: 'x' }])));
  show('notesChangeLog', await h(() => window.notesChangeLog ?? null));
  show('read_rows 0..3', await exec('lite_read_rows', { start: 0, count: 3, columns: null }));
  // 行を足す(最後に 2 行)
  const add1 = await exec('lite_add_rows', {
    rows: [
      { cells: [{ column: 'product', value: 'チェア' }, { column: 'qty', value: 3 }, { column: 'region', value: '関西' }] },
      { cells: [{ column: 'product', value: '存在しない' }, { column: 'qty', value: 5000 }, { column: 'store', value: 'x' }, { column: 'cost', value: 1 }] },
    ],
    before: null,
    after: null,
  });
  show('add_rows end', add1);
  show('confirmLog', await h(() => window.confirmLog));
  show('rowsChangeLog', await h(() => (window.rowsChangeLog ?? []).map((e) => ({ length: e.length, last: e.keys.slice(-3) }))));
  show('createRowCount', await h(() => window.createRowCount));
  show('counts text', await page.textContent('[data-testid=counts]'));
  show('activeCell', await h(() => window.grid.getState().activeCell ?? null));
  // 行 5 の後ろに 1 行
  const add2 = await exec('lite_add_rows', { rows: [{ cells: [{ column: 'note', value: '5 の後ろ' }] }], before: null, after: 5 });
  show('add_rows after 5', add2);
  show('read_rows 3..4', await exec('lite_read_rows', { start: 3, count: 4, columns: ['id', 'note', 'product'] }));
  // 既にある行を消す(原価 = 見せない列に値がある)
  show('delete existing', await exec('lite_delete_rows', { rowKeys: [10, 11] }));
  // AI が足した行を消す(原価は createRow の 0)
  show('delete added', await exec('lite_delete_rows', { rowKeys: add1.rowKeys }));
  show('delete missing', await exec('lite_delete_rows', { rowKeys: [99999] }));
  // Ctrl+Z で足した行が戻る?
  await page.click('.ssg-body-cell >> nth=5');
  const before = await h(() => window.grid.getRowCounts());
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(300);
  const after1 = await h(() => window.grid.getRowCounts());
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(300);
  const after2 = await h(() => window.grid.getRowCounts());
  show('Ctrl+Z counts', { before, after1, after2 });
  await page.screenshot({ path: 'shot-lite.png' });
  show('console', clean().join('\n'));
  await browser.close();
})();