const { open, j } = require('./lib.cjs');
(async () => {
  const { browser, page, exec, h, logs } = await open('/');
  const run = async (label, name, input) => {
    const out = await exec(name, input);
    console.log(`--- ${label}: ${name} ${JSON.stringify(input)}\n${JSON.stringify(out).slice(0, 1200)}`);
    return out;
  };
  await run('close groups', 'sales_open_rows', { target: 'groups', open: false, keys: null, column: null });
  await run('set_cells qty on row in closed group + cost + region + bad', 'sales_set_cells', { edits: [
    { rowKey: 2999, column: 'qty', value: '12' },
    { rowKey: 2999, column: 'cost', value: 1 },
    { rowKey: 2999, column: 'region', value: '関東' },
    { rowKey: 2999, column: 'product', value: 'チェア' },
    { rowKey: 2999, column: 'product', value: '椅子' },
    { rowKey: 2999, column: 'qty', value: -5 },
    { rowKey: 'nope', column: 'qty', value: 1 },
    { rowKey: 1, column: 'zzz', value: 1 },
  ] });
  console.log('groups open', await h(() => window.gridHandle.getGroupRows().filter((g) => !g.collapsed).map((g) => g.label).join(',')));
  console.log('row 2999', await h(() => JSON.stringify(window.gridHandle.getExportData({ rows: { start: 0, count: 1 } }))).catch((e) => e.message));
  console.log('rowsChangeCount', await h(() => window.rowsChangeCount));
  await run('read changes', 'sales_read_changes', { start: 0, count: 10 });
  const gv = await exec('sales_get_view', {});
  console.log('unsaved', JSON.stringify(gv.view.unsavedChanges));
  // human edits hidden cost on row 5 and visible qty on row 18
  await h(() => window.gridHandle.expandAllGroups());
  console.log('human set', await h(() => JSON.stringify(window.gridHandle.setCellValues([{ rowKey: 5, columnKey: 'cost', value: 7777 }, { rowKey: 18, columnKey: 'qty', value: 3 }, { rowKey: 26, columnKey: 'cost', value: 1 }, { rowKey: 26, columnKey: 'note', value: 'x' }]))));
  await page.waitForTimeout(200);
  await run('read changes after human cost edit', 'sales_read_changes', { start: 0, count: 10 });
  const gv2 = await exec('sales_get_view', {});
  console.log('unsaved', JSON.stringify(gv2.view.unsavedChanges));
  await run('revert row 5 (hidden col change)', 'sales_revert_changes', { rowKeys: [5] });
  await run('revert all', 'sales_revert_changes', { rowKeys: null });
  await run('read changes after revert', 'sales_read_changes', { start: 0, count: 10 });
  console.log('row5 cost (handle)', await h(() => window.gridHandle.getChanges().rows.map((r) => `${r.key}:${r.columns}`).join(';')));
  await run('revert nonexistent', 'sales_revert_changes', { rowKeys: [12345] });
  // undo via keyboard
  console.log('LOGS', logs.filter((l) => !l.includes('[HMR]') && !l.includes('React DevTools')).join('\n'));
  await browser.close();
})();