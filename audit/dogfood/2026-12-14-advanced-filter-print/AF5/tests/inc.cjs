const L = require('./lib.cjs');
(async () => {
  const { browser, page } = await L.open(`http://127.0.0.1:5815/?fail=0&count=3000`, { dsf: 1 });
  await page.waitForSelector('.ssg-root', { timeout: 20000 });
  await L.sleep(400);
  await page.evaluate(() => window.__grid.openAdvancedFilter());
  await L.sleep(500);
  const top = page.locator('.ssg-advanced-filter > .ssg-advanced-filter-add');
  await top.locator('text=+ 条件').click(); await top.locator('text=+ 条件').click();
  const rows = page.locator('[data-ssg-advanced-filter-row]');
  await rows.nth(0).locator('.ssg-advanced-filter-column').selectOption('measured');
  await rows.nth(0).locator('.ssg-advanced-filter-input').fill('abc');
  await rows.nth(1).locator('.ssg-advanced-filter-column').selectOption('equipName');
  await rows.nth(1).locator('.ssg-advanced-filter-input').fill('ポンプ');
  await L.sleep(200);
  const info = await page.evaluate(() => {
    const r0 = document.querySelector('[data-ssg-advanced-filter-row]');
    const inp = r0.querySelector('.ssg-advanced-filter-input');
    return {
      state: document.querySelector('.ssg-advanced-filter-state')?.textContent,
      r0: r0.outerHTML.slice(0, 600),
      inputInvalid: inp.getAttribute('aria-invalid'), describedby: inp.getAttribute('aria-describedby'),
      rowLabel: r0.getAttribute('aria-label'),
      applyDisabled: document.querySelector('.ssg-advanced-filter-apply')?.disabled,
    };
  });
  console.log(JSON.stringify(info, null, 1));
  await page.locator('.ssg-advanced-filter-apply').click();
  await L.sleep(400);
  console.log(JSON.stringify(await page.evaluate(() => ({ af: window.__grid.getState().filters.advancedFilter, shown: window.__grid.getRowCounts(), state: document.querySelector('.ssg-advanced-filter-state')?.textContent, rowsLeft: document.querySelectorAll('[data-ssg-advanced-filter-row]').length, chip: document.querySelector('.ssg-filter-chip--advanced')?.textContent })), null, 1));
  await browser.close();
})();
