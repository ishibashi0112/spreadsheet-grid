const { open } = require('./lib-pw.cjs');
const { cell, grid, findRow, filterLogs, visibleKeys } = require('./helpers.cjs');
(async () => {
  const base = process.argv[2] ?? 'http://localhost:3502';
  const { browser, page, logs } = await open(base + '/');
  await page.locator('.ssg-body-row').first().waitFor();
  await page.waitForTimeout(600);
  const info = () => page.evaluate(() => Array.from(document.querySelectorAll('.ssg-body-row[data-pane="center"]')).map((r) => [r.getAttribute('data-row-key'), r.querySelector('[data-ssg-tree-level]')?.getAttribute('data-ssg-tree-level'), r.querySelector('[data-ssg-col-key="estimate"]')?.textContent, r.getBoundingClientRect().top]).sort((a, b) => a[3] - b[3]).map((x) => x.slice(0, 3).join(':')).slice(0, 14).join(' '));
  console.log('initial', await info());
  await grid(page, (g) => g.applyState({ sort: [{ key: 'estimate', direction: 'desc' }] }));
  await page.waitForTimeout(500);
  console.log('state sort', JSON.stringify(await grid(page, (g) => g.getState().sort)));
  console.log('applyState desc', await info());
  await grid(page, (g) => g.applyState({ sort: [] }));
  await page.waitForTimeout(300);
  // UI: column menu
  const hdr = page.locator('.ssg-header-cell[data-ssg-col-key="estimate"]').first();
  await hdr.hover();
  await page.waitForTimeout(200);
  const menuBtn = hdr.locator('button[aria-haspopup], .ssg-header-menu-button, button').last();
  await menuBtn.click();
  await page.waitForTimeout(400);
  const items = await page.evaluate(() => Array.from(document.querySelectorAll('[role="menuitem"], [role="menuitemradio"]')).map((e) => e.textContent));
  console.log('menu items', JSON.stringify(items));
  await page.locator('[role="menuitemradio"], [role="menuitem"]').filter({ hasText: /desc/i }).first().click();
  await page.waitForTimeout(500);
  console.log('state sort', JSON.stringify(await grid(page, (g) => g.getState().sort)));
  console.log('menu desc', await info());
  await grid(page, (g) => g.expandAllTreeRows());
  await page.waitForTimeout(400);
  console.log('expanded', await info());
  // asc on name (text) to compare
  await grid(page, (g) => g.applyState({ sort: [{ key: 'start', direction: 'asc' }] }));
  await page.waitForTimeout(400);
  console.log('start asc', await page.evaluate(() => Array.from(document.querySelectorAll('.ssg-body-row[data-pane="center"]')).map((r) => [r.getAttribute('data-row-key'), r.querySelector('[data-ssg-tree-level]')?.getAttribute('data-ssg-tree-level'), r.querySelector('[data-ssg-col-key="start"]')?.textContent, r.getBoundingClientRect().top]).sort((a, b) => a[3] - b[3]).map((x) => x.slice(0, 3).join(':')).slice(0, 14).join(' ')));
  console.log(filterLogs(logs).join('\n'));
  await browser.close();
})();
