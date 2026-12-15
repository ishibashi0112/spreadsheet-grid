const { open, waitRows } = require('./lib');
(async () => {
  const { browser, page, logs } = await open('/');
  await waitRows(page);
  const r = await page.evaluate(() => { const d = window.__af2.grid().getExportData({ includeRowKeys: true }); return { keys: Object.keys(d), n: d.rows.length, rk: d.rowKeys && d.rowKeys.slice(0,3), cols: d.columns && d.columns.slice(0,2) }; });
  console.log(JSON.stringify(r));
  // width check of operator select
  await page.getByRole('button', { name: 'Advanced filter' }).click();
  await page.getByRole('button', { name: '+ Condition' }).first().click();
  await page.locator('select.ssg-advanced-filter-column').selectOption('amount');
  console.log(await page.evaluate(() => { const s = document.querySelector('select.ssg-advanced-filter-operator'); const cs = getComputedStyle(s); return { value: s.value, text: s.selectedOptions[0].text, w: s.getBoundingClientRect().width, scrollW: s.scrollWidth, font: cs.font }; }));
  await page.locator('select.ssg-advanced-filter-operator').screenshot({ path: '../shots/05-operator-select.png' });
  await browser.close();
})();
