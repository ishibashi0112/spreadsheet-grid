const { open } = require('./lib.cjs');
(async () => {
  const { browser, page } = await open('fail=0&rows=20000');
  const f = () => page.evaluate(() => { const a = document.activeElement; return a ? `${a.tagName}.${String(a.className).split(' ')[0]}[${a.getAttribute('aria-label') || ''}]${(a.textContent || '').slice(0, 10)}` : null; });
  await page.locator('.ssg-body-cell').nth(3).click();
  await page.evaluate(() => window.__af3.grid.openAdvancedFilter());
  await page.waitForTimeout(800);
  console.log('empty builder ->', await f());
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.evaluate(() => window.__af3.grid.applyState({ filters: { ...window.__af3.grid.getState().filters, advancedFilter: { join: 'or', items: [{ columnKey: 'dept', filter: { kind: 'set', mode: 'include', values: ['営業部'] } }] } } }));
  await page.waitForTimeout(500);
  await page.locator('.ssg-body-cell').nth(3).click();
  await page.evaluate(() => window.__af3.grid.openAdvancedFilter());
  await page.waitForTimeout(800);
  console.log('with condition ->', await f());
  // チップから開く
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.locator('.ssg-filter-chip--advanced button').first().click();
  await page.waitForTimeout(800);
  console.log('from chip ->', await f());
  await browser.close();
})();
