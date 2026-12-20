const { open, j } = require('./lib.cjs');
(async () => {
  const { browser, page, logs, exec, h } = await open('/');
  const run = async (label, name, input) => {
    const out = await exec(name, input);
    console.log(`--- ${label}: ${name} ${JSON.stringify(input)}\n${JSON.stringify(out).slice(0, 800)}`);
    return out;
  };
  const exp = () => h(() => JSON.stringify(window.gridHandle.getExpandedDetailRowKeys()));
  await run('open detail 1,18', 'sales_open_rows', { target: 'detailRows', open: true, keys: [1, '18'], column: null });
  console.log('expanded', await exp());
  await page.waitForTimeout(300);
  console.log('detail panels in DOM', await h(() => [...document.querySelectorAll('[data-testid^=detail-]')].map((e) => e.dataset.testid).join(',')));
  await page.screenshot({ path: 'shot-detail.png' });
  await run('open detail all (must refuse)', 'sales_open_rows', { target: 'detailRows', open: true, keys: null, column: null });
  await run('open detail already open + missing', 'sales_open_rows', { target: 'detailRows', open: true, keys: [1, 999999, 'abc'], column: null });
  await run('detail with column', 'sales_open_rows', { target: 'detailRows', open: true, keys: [25], column: 'qty' });
  console.log('expanded', await exp());
  // open detail in closed group
  await run('close groups', 'sales_open_rows', { target: 'groups', open: false, keys: null, column: null });
  await run('open detail 2999 (closed group)', 'sales_open_rows', { target: 'detailRows', open: true, keys: [2999], column: null });
  console.log('expanded', await exp());
  console.log('groups open', await h(() => window.gridHandle.getGroupRows().filter((g) => !g.collapsed).map((g) => g.label).join(',')));
  const gv = await exec('sales_get_view', {});
  console.log('view.detailRows', JSON.stringify(gv.view.detailRows));
  await run('close one detail', 'sales_open_rows', { target: 'detailRows', open: false, keys: [1], column: null });
  console.log('expanded', await exp());
  await run('close all details', 'sales_open_rows', { target: 'detailRows', open: false, keys: null, column: null });
  console.log('expanded', await exp());
  await run('close all details again', 'sales_open_rows', { target: 'detailRows', open: false, keys: null, column: null });
  // detail of filtered-out row
  await run('filter qty >= 39', 'sales_set_view', { mode: 'replace', filters: [{ column: 'qty', op: '>=', value: '39', to: null, values: null }], sort: null, search: null, hiddenColumns: null });
  const rr = await run('read', 'sales_read_rows', { start: 0, count: 2, columns: ['id', 'qty'] });
  await run('open detail of filtered-out row 1', 'sales_open_rows', { target: 'detailRows', open: true, keys: [1], column: null });
  console.log('expanded', await exp());
  console.log('LOGS', logs.filter((l) => !l.includes('[HMR]') && !l.includes('React DevTools')).join('\n'));
  await browser.close();
})();