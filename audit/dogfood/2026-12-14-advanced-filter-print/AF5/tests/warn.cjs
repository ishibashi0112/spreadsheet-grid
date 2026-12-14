const L = require('./lib.cjs');
(async () => {
  const { browser, page, logs } = await L.open(`http://127.0.0.1:5815/?fail=0`);
  await page.waitForSelector('.ssg-root', { timeout: 20000 });
  await L.sleep(500);
  const mark = async (m) => { await L.sleep(300); logs.push(`--- ${m}`); };
  await page.evaluate(() => window.__grid.openAdvancedFilter()); await mark('open');
  await page.click('.ssg-advanced-filter > .ssg-advanced-filter-add >> text=+ 条件'); await mark('add');
  const rows = page.locator('[data-ssg-advanced-filter-row]');
  await rows.nth(0).locator('.ssg-advanced-filter-column').selectOption('equipName'); await mark('col');
  await rows.nth(0).locator('.ssg-advanced-filter-input').click();
  await page.keyboard.type('冷却塔'); await mark('type');
  await page.evaluate(() => window.__grid.applyState({ filters: { advancedFilter: { join: 'or', items: [{ columnKey: 'location', filter: { kind: 'set', values: ['研究棟'] } }] } } })); await mark('applyState while open');
  await page.click('.ssg-advanced-filter > .ssg-advanced-filter-add >> text=+ まとまり'); await mark('add group');
  await page.click('.ssg-advanced-filter-apply').catch(()=>{}); await mark('apply');
  await page.locator('.ssg-filter-chip--advanced .ssg-filter-chip-clear').click(); await mark('chip x');
  console.log(logs.map((l) => l.slice(0, 160)).join('\n'));
  await browser.close();
})();
