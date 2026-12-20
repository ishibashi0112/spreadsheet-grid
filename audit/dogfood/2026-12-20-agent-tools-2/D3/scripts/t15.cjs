const { open } = require('./lib.cjs');
(async () => {
  const { browser, page, exec, h } = await open('/?cfg=d');
  console.log('close all', JSON.stringify(await exec('sales_open_rows', { target: 'groups', open: false, keys: null, column: null })));
  console.log('screen collapsed count', await h(() => window.gridHandle.getGroupRows().filter((g) => g.collapsed).length), 'of', await h(() => window.gridHandle.getGroupRows().length));
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'shot-cfg-d-closed.png' });
  const gv = await exec('sales_get_view', {});
  console.log(JSON.stringify(gv.view));
  console.log('go_to_row 2', JSON.stringify(await exec('sales_go_to_row', { rowKey: 2, index: null, column: null })));
  console.log('screen collapsed count', await h(() => window.gridHandle.getGroupRows().filter((g) => g.collapsed).length));
  await browser.close();
})();