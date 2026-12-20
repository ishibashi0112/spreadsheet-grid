// 行グルーピングの表(足せない・消せる)と、展開行の表
const { open } = require('./lib.cjs');
(async () => {
  const { browser, page, exec, h, show, clean } = await open('/grouped');
  show('grouped caps', await h(() => window.grid.getCapabilities()));
  show('detail caps', await h(() => window.tables.detail.grid.getCapabilities()));
  show('add_rows grouped', await exec('grouped_add_rows', { rows: [{ cells: [] }], before: null, after: null }));
  show('handle insertRows grouped', await h(() => window.grid.insertRows({ count: 1 })));
  show('createRowCount', await h(() => window.createRowCount ?? 0));
  show('groups', await h(() => window.grid.getGroupRows().slice(0, 6).map((g) => `${g.key}:${g.leafCount ?? g.count ?? ''}`)));
  // すべて閉じてから、閉じたグループの中の行を消す
  await h(() => window.grid.collapseAllGroups());
  await page.waitForTimeout(200);
  show('handle deleteRows collapsed', await h(() => window.grid.deleteRows([1], { dryRun: true })));
  show('handle setCellNotes collapsed', await h(() => window.grid.setCellNotes([{ rowKey: 1, columnKey: 'note', text: 'x' }], { dryRun: true })));
  const rr = await exec('grouped_read_rows', { start: 0, count: 3, columns: ['id', 'region', 'product'] });
  show('read_rows collapsed', rr);
  const del = await exec('grouped_delete_rows', { rowKeys: [rr.rows[0].key] });
  show('delete_rows in collapsed group', del);
  show('groups open after', await h(() => window.grid.getState().closedGroups?.length));
  show('set_notes in collapsed group', await (async () => { await h(() => window.grid.collapseAllGroups()); await page.waitForTimeout(200); return exec('grouped_set_notes', { notes: [{ rowKey: rr.rows[1].key, column: 'note', text: '閉じたグループの中' }] }); })());
  show('closedGroups after set_notes', await h(() => window.grid.getState().closedGroups?.length));
  await h(() => window.grid.expandAllGroups());
  await page.waitForTimeout(200);
  // グループの最後の 1 行(北海道)を全部消す
  const hok = await h(() => window.grid.getExportData({ includeRowKeys: true }).rows.length);
  show('export rows', hok);
  const g = await exec('grouped_get_view', {});
  show('get_view rowGroups', g.view.rowGroups);
  show('ui: group row count', await h(() => document.querySelectorAll('.ssg-group-row, [data-ssg-group-row]').length));
  // 合計の行(グループ行)のキーは消せない
  show('delete group key', await exec('grouped_delete_rows', { rowKeys: ['hokkaido', '北海道'] }));
  // 展開行の表
  const ex = (n, i) => exec(n, i, 'detail');
  show('detail open 5', await ex('detail_open_rows', { target: 'detailRows', open: true, keys: [5], column: null }));
  await page.waitForTimeout(200);
  show('detail visible', await page.$('[data-testid=detail-5]') !== null);
  show('detail add after 5', await ex('detail_add_rows', { rows: [{ cells: [{ column: 'note', value: '5 の後ろ' }] }], before: null, after: 5 }));
  await page.waitForTimeout(200);
  show('detail order', (await ex('detail_read_rows', { start: 3, count: 4, columns: ['id', 'note'] })).rows.map((r) => `${r.key}:${r.cells[1]}`).join(' '));
  show('detail expanded keys', await h(() => window.tables.detail.grid.getExpandedDetailRowKeys()));
  // 展開した行を消す
  show('detail delete 5', await ex('detail_delete_rows', { rowKeys: [5] }));
  await page.waitForTimeout(200);
  show('detail panel after delete', await page.$('[data-testid=detail-5]') !== null);
  show('detail expanded keys after delete', await h(() => window.tables.detail.grid.getExpandedDetailRowKeys()));
  show('get_view detailRows', (await ex('detail_get_view', {})).view.detailRows);
  await page.screenshot({ path: 'shot-grouped.png', fullPage: true });
  show('console', clean().join('\n'));
  await browser.close();
})();