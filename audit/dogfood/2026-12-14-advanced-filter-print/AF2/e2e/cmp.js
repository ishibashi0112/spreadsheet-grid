const { open, waitRows } = require('./lib');
const { install } = require('./helpers');
const log = (...a) => console.log(...a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))));
(async () => {
  const kill = setTimeout(() => { console.log('TIMEOUT'); process.exit(2); }, 150000);
  const { browser, page, logs } = await open('/');
  await waitRows(page);
  await install(page);
  // column filter popover of Stage
  await page.locator('[data-ssg-col-key="stage"]').first().click();
  await page.keyboard.press('Alt+ArrowDown');
  await page.waitForTimeout(300);
  await page.getByRole('menuitem', { name: 'Filter…' }).click();
  await page.waitForTimeout(800);
  log('stage popover options', await page.evaluate(() => { const p = document.querySelector('.ssg-filter-popover, .ssg-popover'); return p && p.innerText.replace(/\s+/g, ' ').slice(0, 300); }));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  // company text filter popover: type + Enter
  await page.locator('[data-row-key="D-00003"] [data-ssg-col-key="company"]').click();
  await page.keyboard.press('Alt+ArrowDown');
  await page.waitForTimeout(300);
  await page.getByRole('menuitem', { name: 'Filter…' }).click();
  await page.waitForTimeout(800);
  log('active in popover', await page.evaluate(() => window.__h.ui().active));
  await page.keyboard.type('acme', { delay: 20 });
  const ev0 = await page.evaluate(() => window.__h.ev());
  await page.keyboard.press('Enter');
  await page.waitForTimeout(600);
  log('popover Enter: events', (await page.evaluate(() => window.__h.ev())) - ev0, 'cf', await page.evaluate(() => window.__af2.grid().getState().filters.columnFilters), 'popover open', await page.locator('.ssg-filter-popover').count());
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.__af2.grid().applyState({ filters: { columnFilters: {} } }));
  // builder: select candidates for stage & owner
  await page.getByRole('button', { name: 'Advanced filter', exact: true }).click();
  await page.waitForSelector('.ssg-advanced-filter');
  await page.getByRole('button', { name: '+ Condition' }).first().click();
  await page.locator('.ssg-advanced-filter-row').nth(0).locator('select.ssg-advanced-filter-column').selectOption('stage');
  log('builder stage choices', await page.locator('.ssg-advanced-filter-row').nth(0).evaluate((r) => [...r.querySelectorAll('button[aria-pressed]')].map((b) => b.textContent)));
  await page.locator('.ssg-advanced-filter-row').nth(0).locator('select.ssg-advanced-filter-column').selectOption('owner');
  log('builder owner choices', await page.locator('.ssg-advanced-filter-row').nth(0).evaluate((r) => [...r.querySelectorAll('button[aria-pressed]')].map((b) => b.textContent)));
  log('builder owner operators', await page.locator('.ssg-advanced-filter-row').nth(0).evaluate((r) => [...r.querySelectorAll('select')[1].options].map((o) => o.text)));
  await page.locator('.ssg-advanced-filter-row').nth(0).locator('select.ssg-advanced-filter-column').selectOption('region');
  log('builder region choices', await page.locator('.ssg-advanced-filter-row').nth(0).evaluate((r) => [...r.querySelectorAll('button[aria-pressed]')].map((b) => b.textContent)));
  log('builder region operators', await page.locator('.ssg-advanced-filter-row').nth(0).evaluate((r) => [...r.querySelectorAll('select')[1].options].map((o) => o.text)));
  for (const k of ['company', 'amount', 'closeDate', 'probability']) {
    await page.locator('.ssg-advanced-filter-row').nth(0).locator('select.ssg-advanced-filter-column').selectOption(k);
    log('ops', k, await page.locator('.ssg-advanced-filter-row').nth(0).evaluate((r) => [...r.querySelectorAll('select')[1].options].map((o) => o.text)));
  }
  log('columns list', await page.locator('.ssg-advanced-filter-row').nth(0).evaluate((r) => [...r.querySelector('select.ssg-advanced-filter-column').options].map((o) => o.text)));
  // Enter in a text value input
  await page.locator('.ssg-advanced-filter-row').nth(0).locator('select.ssg-advanced-filter-column').selectOption('company');
  await page.locator('.ssg-advanced-filter-row').nth(0).locator('input').click();
  await page.keyboard.type('acme', { delay: 20 });
  const ev1 = await page.evaluate(() => window.__h.ev());
  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  log('builder Enter events', (await page.evaluate(() => window.__h.ev())) - ev1, 'draft', await page.evaluate(() => window.__h.ui().draft), 'active', await page.evaluate(() => window.__h.ui().active));
  await page.keyboard.press('Control+Enter');
  await page.waitForTimeout(500);
  log('builder Ctrl+Enter events', (await page.evaluate(() => window.__h.ev())) - ev1);
  await browser.close();
  clearTimeout(kill);
})();
