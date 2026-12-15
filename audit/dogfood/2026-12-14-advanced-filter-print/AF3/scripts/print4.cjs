const { open } = require('./lib.cjs');
const P = require('./printlib.cjs');
(async () => {
  const { browser, page } = await open(`fail=0&total`);
  await P.installPrintSpy(page);
  await page.evaluate(() => window.__af3.grid.applyState({ filters: { advancedFilter: { join: 'and', items: [{ columnKey: 'date', filter: { kind: 'dateSet', condition: { mode: 'range', from: '2026-03-01', to: '2026-03-01' }, set: null } }, { columnKey: 'dept', filter: { kind: 'set', values: ['人事部'] } }] } } }));
  await page.waitForTimeout(1200);
  console.log(JSON.stringify(await page.evaluate(() => window.__af3.grid.print({ title: '取引明細' }))));
  await page.waitForTimeout(400);
  const html = await page.evaluate(() => window.__prints.at(-1)?.html);
  console.log(await P.htmlToPng(browser, html, 'pr-totalrow', 20));
  await browser.close();
})();
