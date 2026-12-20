const { open, j } = require('./lib.cjs');
(async () => {
  const { browser, page, exec, h, logs } = await open('/?cfg=d');
  const gv = await exec('sales_get_view', {});
  console.log('rowGroups', JSON.stringify(gv.view.rowGroups));
  console.log('screen', await h(() => window.gridHandle.getGroupRows().slice(0, 8).map((g) => `${g.level}:${g.label}(${g.leafCount})`).join(', ')));
  const rr = await exec('sales_read_rows', { start: 0, count: 3, columns: null });
  console.log('read', JSON.stringify(rr));
  const rr2 = await exec('sales_read_rows', { start: 500, count: 3, columns: ['id'] });
  console.log('read 500', JSON.stringify(rr2));
  console.log('open 関西', JSON.stringify(await exec('sales_open_rows', { target: 'groups', open: false, keys: ['関西'], column: null })));
  console.log('screen closed', await h(() => window.gridHandle.getGroupRows().filter((g) => g.collapsed).map((g) => `${g.level}:${g.label}`).join(', ')));
  console.log('close all', JSON.stringify(await exec('sales_open_rows', { target: 'groups', open: false, keys: null, column: null })));
  const gv2 = await exec('sales_get_view', {});
  console.log('rowGroups after close all', JSON.stringify(gv2.view.rowGroups).slice(0, 600));
  await page.screenshot({ path: 'shot-cfg-d.png' });
  console.log('LOGS', logs.filter((l) => !l.includes('[HMR]') && !l.includes('React DevTools')).join('\n'));
  await browser.close();
})();