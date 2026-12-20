const { open, j } = require('./lib.cjs');
(async () => {
  for (const cfg of ['b', 'c']) {
    const { browser, page, logs, exec } = await open('/?cfg=' + cfg);
    const gv = await exec('sales_get_view', {});
    console.log('=== cfg', cfg);
    console.log(j({ columns: gv.columns, rowGroups: gv.view.rowGroups, other: gv.otherConditions, edit: gv.editableColumns }));
    await page.screenshot({ path: `shot-cfg-${cfg}.png` });
    console.log('LOGS', logs.filter((l) => !l.includes('[HMR]') && !l.includes('React DevTools')).join('\n'));
    await browser.close();
  }
})();