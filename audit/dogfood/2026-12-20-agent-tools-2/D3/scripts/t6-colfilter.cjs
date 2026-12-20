const { open, j } = require('./lib.cjs');
(async () => {
  {
    const { browser, exec, h } = await open('/');
    const st = () => h(() => window.gridHandle.getGroupRows().map((g) => `${g.label}${g.collapsed ? '(閉)' : ''}`).join(', '));
    console.log('A before', await st());
    console.log(JSON.stringify(await exec('sales_open_rows', { target: 'groups', open: false, keys: null, column: 'prefecture' })));
    console.log('A after close prefecture-level', await st());
    console.log(JSON.stringify(await exec('sales_open_rows', { target: 'groups', open: true, keys: null, column: 'region' })));
    console.log('A after open region-level', await st());
    // keys + column
    console.log(JSON.stringify(await exec('sales_open_rows', { target: 'groups', open: false, keys: ['北海道'], column: 'prefecture' })));
    console.log('A after close 北海道 (prefecture)', await st());
    const gv = await exec('sales_get_view', {});
    console.log(JSON.stringify(gv.view.rowGroups.groups.filter((g) => g.path.startsWith('北海道'))));
    await browser.close();
  }
  {
    const { browser, exec, h } = await open('/?cfg=b');
    const st = () => h(() => window.gridHandle.getGroupRows().filter((g) => g.collapsed).map((g) => g.label).join(','));
    await h(() => { const g = window.gridHandle.getGroupRows().find((x) => x.level === 1); window.gridHandle.setGroupCollapsed(g.groupKey, true); });
    console.log('B closed before', await st());
    console.log(JSON.stringify(await exec('sales_open_rows', { target: 'groups', open: true, keys: null, column: null })));
    console.log('B closed after open-all', await st());
    await h(() => { const g = window.gridHandle.getGroupRows().find((x) => x.level === 1); window.gridHandle.setGroupCollapsed(g.groupKey, true); });
    console.log(JSON.stringify(await exec('sales_open_rows', { target: 'groups', open: true, keys: ['関西'], column: null })));
    console.log('B closed after open 関西 by name', await st());
    console.log(JSON.stringify(await exec('sales_open_rows', { target: 'groups', open: true, keys: null, column: 'region' })));
    console.log('B closed after open region-level', await st());
    await browser.close();
  }
})();