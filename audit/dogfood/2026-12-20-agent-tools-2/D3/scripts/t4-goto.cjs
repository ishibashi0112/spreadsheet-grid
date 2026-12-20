const { open, j } = require('./lib.cjs');
(async () => {
  const { browser, page, logs, exec, h } = await open('/');
  const groupsState = () => h(() => window.gridHandle.getGroupRows().filter((g) => !g.collapsed).map((g) => g.label).join(', '));
  const run = async (label, name, input) => {
    const out = await exec(name, input);
    console.log(`--- ${label}: ${name} ${JSON.stringify(input)}\n${JSON.stringify(out)}`);
    return out;
  };
  await run('missing keys close', 'sales_open_rows', { target: 'groups', open: false });
  console.log('open groups on screen:', await groupsState());
  await run('close all', 'sales_open_rows', { target: 'groups', open: false, keys: null, column: null });
  const r0 = await run('read rows 0..3', 'sales_read_rows', { start: 0, count: 3, columns: null });
  const r1 = await run('read rows 600..602', 'sales_read_rows', { start: 600, count: 3, columns: ['id', 'qty'] });
  // go to index 1000 (in a closed group)
  await run('go_to_row index 1000', 'sales_go_to_row', { rowKey: null, index: 1000, column: 'qty' });
  console.log('open groups on screen:', await groupsState());
  console.log('active', await h(() => JSON.stringify(window.gridHandle.getActiveCell())));
  const r2 = await run('read rows 1000', 'sales_read_rows', { start: 1000, count: 1, columns: null });
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'shot-goto-1000.png' });
  await run('close all', 'sales_open_rows', { target: 'groups', open: false, keys: null, column: null });
  await run('go_to_row rowKey 2999 as string', 'sales_go_to_row', { rowKey: '2999', index: null, column: null });
  console.log('open groups on screen:', await groupsState());
  console.log('active', await h(() => JSON.stringify(window.gridHandle.getActiveCell())));
  await run('go_to_row both', 'sales_go_to_row', { rowKey: 5, index: 3, column: null });
  await run('go_to_row neither', 'sales_go_to_row', { rowKey: null, index: null, column: null });
  await run('go_to_row index out of range', 'sales_go_to_row', { rowKey: null, index: 3000, column: null });
  await run('go_to_row negative', 'sales_go_to_row', { rowKey: null, index: -1, column: null });
  await run('go_to_row fractional', 'sales_go_to_row', { rowKey: null, index: 1.5, column: null });
  await run('go_to_row hidden col cost', 'sales_go_to_row', { rowKey: 10, index: null, column: 'cost' });
  await run('go_to_row group col region', 'sales_go_to_row', { rowKey: 10, index: null, column: 'region' });
  await run('go_to_row nonexistent key', 'sales_go_to_row', { rowKey: 999999, index: null, column: null });
  console.log('active', await h(() => JSON.stringify(window.gridHandle.getActiveCell())));
  // read_rows edge cases
  await run('read rows hidden col', 'sales_read_rows', { start: 0, count: 2, columns: ['cost'] });
  await run('read rows group col', 'sales_read_rows', { start: 0, count: 2, columns: ['region', 'prefecture'] });
  await run('read rows count 0', 'sales_read_rows', { start: 0, count: 0, columns: ['id'] });
  await run('read rows count 51', 'sales_read_rows', { start: 2995, count: 51, columns: ['id'] });
  await run('read rows start beyond', 'sales_read_rows', { start: 5000, count: 5, columns: ['id'] });
  await run('read rows row 7 (injection note)', 'sales_read_rows', { start: 0, count: 600, columns: ['id', 'note'] }).then(() => {});
  console.log('LOGS', logs.filter((l) => !l.includes('[HMR]') && !l.includes('React DevTools')).join('\n'));
  await browser.close();
})();