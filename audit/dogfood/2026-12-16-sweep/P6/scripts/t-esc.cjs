const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  for (const [v, port] of [['v1', 5506], ['v2', 5516]]) {
    for (const qs of ['', '?ime=1']) {
      const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
      await page.goto(`http://localhost:${port}/min/p6.html${qs}`);
      await page.waitForSelector('.ssg-body-cell');
      await page.waitForTimeout(400);
      const cell = page.locator('[data-row-key="3"] [data-ssg-col-key="qty"]').first();
      await cell.click();
      await page.waitForTimeout(150);
      const before = await page.evaluate(() => JSON.stringify(window.__app.grid.getSelection()));
      await page.keyboard.press('Escape');
      await page.waitForTimeout(150);
      const after = await page.evaluate(() => JSON.stringify(window.__app.grid.getSelection()));
      const act = await page.evaluate(() => JSON.stringify(window.__app.grid.getActiveCell()));
      const bar = await page.evaluate(() => document.querySelector('.ssg-bar--bottom')?.textContent);
      console.log(v, qs || '(none)', 'before', before, 'after', after, 'active', act, 'bar', bar);
      await page.close();
    }
  }
  await browser.close();
})();
