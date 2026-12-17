const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  for (const port of (process.argv[2] ? process.argv.slice(2).map(Number) : [5506, 5516])) {
    const ctx = await browser.newContext({ viewport: { width: 900, height: 700 }, permissions: ['clipboard-read', 'clipboard-write'] });
    const page = await ctx.newPage();
    await page.goto(`http://localhost:${port}/min/p6.html`);
    await page.waitForSelector('.ssg-body-cell'); await page.waitForTimeout(400);
    const sel = async () => page.evaluate(() => { const g = window.__app.grid; const s = g.getSelection(); const vis = [...document.querySelectorAll('[data-row-key="10"] [data-ssg-col-key="qty"]')].some(e => { const r = e.getBoundingClientRect(); const root = document.querySelector('.ssg-root').getBoundingClientRect(); return r.top >= root.top && r.bottom <= root.bottom; }); return JSON.stringify({ range: s?.range, active: g.getActiveCell(), row10Visible: vis }); });
    const cell = (r, c) => page.locator(`[data-row-key="${r}"] [data-ssg-col-key="${c}"]`).first();
    await page.evaluate(() => navigator.clipboard.writeText('1\t2\n3\t4\n5\t6'));
    await cell(10, 'qty').click(); await page.keyboard.press('Control+v'); await page.waitForTimeout(200);
    console.log(port, 'paste', await sel());
    await page.keyboard.press('Control+z'); await page.waitForTimeout(200);
    console.log(port, 'undo', await sel());
    await page.keyboard.press('Control+End'); await page.waitForTimeout(300);
    console.log(port, 'ctrl+end', await sel());
    await page.keyboard.press('Control+y'); await page.waitForTimeout(400);
    console.log(port, 'redo', await sel());
    await page.keyboard.press('Control+End'); await page.waitForTimeout(300);
    await page.keyboard.press('Control+z'); await page.waitForTimeout(400);
    console.log(port, 'undo again', await sel());
    await ctx.close();
  }
  await browser.close();
})();
