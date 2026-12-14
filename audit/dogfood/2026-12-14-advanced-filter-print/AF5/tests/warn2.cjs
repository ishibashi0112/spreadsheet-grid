const L = require('./lib.cjs');
(async () => {
  const { browser, page, logs } = await L.open(`http://127.0.0.1:5815/?fail=0`);
  await page.waitForSelector('.ssg-root', { timeout: 20000 });
  await L.sleep(500);
  const mark = async (m) => { await L.sleep(400); logs.push(`--- ${m}`); };
  await page.evaluate(() => window.__grid.openAdvancedFilter()); await mark('open (empty)');
  await page.evaluate(() => window.__grid.openAdvancedFilter()); await mark('open again (empty)');
  await page.evaluate(() => window.__grid.applyState({ filters: { advancedFilter: { join: 'and', items: [{ columnKey: 'note', filter: { kind: 'text', value: '錆' } }] } } })); await mark('applyState while open');
  await page.evaluate(() => window.__grid.openAdvancedFilter()); await mark('open again (with filter)');
  await page.evaluate(() => window.__grid.openAdvancedFilter()); await mark('open again 2');
  await page.locator('.ssg-toolpanel .ssg-popover-close').click(); await mark('close');
  await page.evaluate(() => window.__grid.openAdvancedFilter()); await mark('open (with filter, closed before)');
  console.log(logs.map((l) => l.slice(0, 130)).filter((l) => !/^\[EFFECT|^  /.test(l)).join('\n'));
  await browser.close();
})();
