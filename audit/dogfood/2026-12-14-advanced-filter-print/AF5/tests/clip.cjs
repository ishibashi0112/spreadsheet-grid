const L = require('./lib.cjs');
(async () => {
  for (const theme of ['light', 'dark']) {
    const { browser, page } = await L.open(`http://127.0.0.1:5815/?fail=0&theme=${theme}`, { dsf: 2, colorScheme: theme });
    await page.waitForSelector('.ssg-root', { timeout: 20000 });
    await L.sleep(400);
    await page.evaluate(() => window.__grid.openAdvancedFilter());
    await L.sleep(500);
    const top = page.locator('.ssg-advanced-filter > .ssg-advanced-filter-add');
    await top.locator('text=+ 条件').click(); await top.locator('text=+ 条件').click(); await top.locator('text=+ 条件').click();
    const rows = page.locator('[data-ssg-advanced-filter-row]');
    await rows.nth(0).locator('.ssg-advanced-filter-column').selectOption('measured');
    await rows.nth(0).locator('.ssg-advanced-filter-input').fill('abc');
    await rows.nth(1).locator('.ssg-advanced-filter-column').selectOption('equipName');
    await rows.nth(1).locator('.ssg-advanced-filter-input').fill('ポンプ');
    await rows.nth(2).locator('.ssg-advanced-filter-column').selectOption('result');
    await page.mouse.move(5, 5);
    await L.sleep(300);
    const box = await page.locator('.ssg-advanced-filter').boundingBox();
    await page.screenshot({ path: `../shots/clip-${theme}.png`, clip: { x: box.x, y: box.y + 30, width: box.width, height: 190 } });
    console.log(theme, await page.evaluate(() => [...document.querySelectorAll('[data-ssg-advanced-filter-row]')].map((r) => `${r.className} col-border:${getComputedStyle(r.querySelector('.ssg-advanced-filter-column')).borderStyle}`)));
    await browser.close();
  }
})();
