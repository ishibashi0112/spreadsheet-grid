// 1 セルの編集 / 範囲の Delete / 貼り付けのやり直しの後の選択。usage: node t-redo3.cjs port...
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  for (const port of process.argv.slice(2).map(Number)) {
    for (const kind of ['edit', 'delete', 'paste1']) {
      const ctx = await browser.newContext({ viewport: { width: 900, height: 700 }, permissions: ['clipboard-read', 'clipboard-write'] });
      const page = await ctx.newPage();
      await page.goto(`http://localhost:${port}/min/p6.html`);
      await page.waitForSelector('.ssg-body-cell'); await page.waitForTimeout(400);
      const sel = async () => page.evaluate(() => { const g = window.__app.grid; const s = g.getSelection(); return JSON.stringify({ r: s?.range && [s.range.start.row, s.range.start.col, s.range.end.row, s.range.end.col], a: g.getActiveCell() && [g.getActiveCell().row, g.getActiveCell().col] }); });
      const cell = (r, c) => page.locator(`[data-row-key="${r}"] [data-ssg-col-key="${c}"]`).first();
      await cell(10, 'qty').click();
      if (kind === 'edit') { await page.keyboard.type('77'); await page.keyboard.press('Enter'); }
      if (kind === 'delete') { await page.keyboard.press('Shift+ArrowDown'); await page.keyboard.press('Shift+ArrowRight'); await page.keyboard.press('Delete'); }
      if (kind === 'paste1') { await page.evaluate(() => navigator.clipboard.writeText('9\t8')); await page.keyboard.press('Control+v'); }
      await page.waitForTimeout(200);
      const after = await sel();
      await page.keyboard.press('Control+z'); await page.waitForTimeout(200);
      const u = await sel();
      await page.keyboard.press('Control+End'); await page.waitForTimeout(300);
      await page.keyboard.press('Control+y'); await page.waitForTimeout(400);
      console.log(port, kind, 'after', after, 'undo', u, 'redo', await sel());
      await ctx.close();
    }
  }
  await browser.close();
})();
