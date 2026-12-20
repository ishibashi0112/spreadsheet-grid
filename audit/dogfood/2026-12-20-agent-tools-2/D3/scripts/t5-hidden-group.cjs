const { open, j } = require('./lib.cjs');
(async () => {
  const { browser, page, logs, exec, h } = await open('/?cfg=b');
  const groupsState = () => h(() => window.gridHandle.getGroupRows().map((g) => `${g.label}${g.collapsed ? '(閉)' : ''}`).join(', '));
  const run = async (label, name, input) => {
    const out = await exec(name, input);
    console.log(`--- ${label}: ${name} ${JSON.stringify(input)}\n${JSON.stringify(out).slice(0, 1500)}`);
    return out;
  };
  console.log('screen groups count', await h(() => window.gridHandle.getGroupRows().length));
  await run('close all', 'sales_open_rows', { target: 'groups', open: false, keys: null, column: null });
  console.log('screen:', await groupsState());
  await run('open all', 'sales_open_rows', { target: 'groups', open: true, keys: null, column: null });
  await run('close region only', 'sales_open_rows', { target: 'groups', open: false, keys: null, column: 'region' });
  console.log('screen:', await groupsState());
  await run('open all again', 'sales_open_rows', { target: 'groups', open: true, keys: null, column: null });
  await run('close by rep name 佐藤', 'sales_open_rows', { target: 'groups', open: false, keys: ['佐藤'], column: null });
  await run('close by path 関西 › 佐藤', 'sales_open_rows', { target: 'groups', open: false, keys: ['関西 › 佐藤'], column: null });
  await run('column rep', 'sales_open_rows', { target: 'groups', open: false, keys: null, column: 'rep' });
  await run('column rep keys 佐藤', 'sales_open_rows', { target: 'groups', open: false, keys: ['佐藤'], column: 'rep' });
  console.log('screen:', await groupsState());
  const gv = await exec('sales_get_view', {});
  console.log('rowGroups', JSON.stringify(gv.view.rowGroups));
  await run('read rows', 'sales_read_rows', { start: 0, count: 3, columns: null });
  await run('read rows rep', 'sales_read_rows', { start: 0, count: 3, columns: ['rep'] });
  // close only rep-level group via handle (human did it), then AI reads get_view
  await h(() => { const g = window.gridHandle.getGroupRows().find((x) => x.level === 1); window.gridHandle.setGroupCollapsed(g.groupKey, true); return g.groupKey; });
  console.log('screen:', await groupsState());
  const gv2 = await exec('sales_get_view', {});
  console.log('rowGroups after human closed one rep group', JSON.stringify(gv2.view.rowGroups));
  await run('open all after human closed one', 'sales_open_rows', { target: 'groups', open: true, keys: null, column: null });
  await run('go_to_row into group', 'sales_go_to_row', { rowKey: 2, index: null, column: null });
  // set_view filter / sort on hidden column rep
  await run('set_view filter rep', 'sales_set_view', { mode: 'refine', filters: [{ column: 'rep', op: 'equals', value: '佐藤', to: null, values: null }], sort: null, search: null, hiddenColumns: null, });
  console.log('LOGS', logs.filter((l) => !l.includes('[HMR]') && !l.includes('React DevTools')).join('\n'));
  await browser.close();
})();