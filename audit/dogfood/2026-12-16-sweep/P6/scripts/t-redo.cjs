const { chromium } = require('playwright');
const ports = process.argv.slice(2).map(Number);
(async () => {
  const browser = await chromium.launch();
  for (const port of ports.length ? ports : [5506, 5516]) {
    const ctx = await browser.newContext({ viewport: { width: 900, height: 700 }, permissions: ['clipboard-read', 'clipboard-write'] });
    const page = await ctx.newPage();
    await page.goto(`http://localhost:${port}/min/p6.html`);
    await page.waitForSelector('.ssg-body-cell');
    await page.waitForTimeout(400);
    const sel = async () => page.evaluate(() => JSON.stringify([window.__app.grid.getSelection()?.range ?? window.__app.grid.getSelection(), window.__app.grid.getActiveCell()]));
    const cell = (r, c) => page.locator(`[data-row-key="${r}"] [data-ssg-col-key="${c}"]`).first();
    // ケース1: qty 3..5 をコピーして 10 へ貼り、別の所を押してから元に戻す→やり直す
    await cell(3, 'qty').click(); await page.keyboard.press('Shift+ArrowDown'); await page.keyboard.press('Shift+ArrowDown');
    await page.keyboard.press('Control+c'); await page.waitForTimeout(100);
    await cell(10, 'qty').click(); await page.keyboard.press('Control+v'); await page.waitForTimeout(200);
    console.log(port, 'after paste', await sel());
    await cell(20, 'name').click(); await page.waitForTimeout(100);
    await page.keyboard.press('Control+z'); await page.waitForTimeout(200);
    console.log(port, 'after undo', await sel());
    await cell(25, 'name').click(); await page.waitForTimeout(100);
    await page.keyboard.press('Control+y'); await page.waitForTimeout(200);
    console.log(port, 'after redo', await sel());
    // ケース2: 2x2 の Delete → 元に戻す → やり直す
    await cell(30, 'qty').click(); await page.keyboard.press('Shift+ArrowDown'); await page.keyboard.press('Shift+ArrowRight');
    await page.keyboard.press('Delete'); await page.waitForTimeout(150);
    await cell(40, 'name').click();
    await page.keyboard.press('Control+z'); await page.waitForTimeout(200);
    console.log(port, 'del undo', await sel());
    await cell(45, 'name').click();
    await page.keyboard.press('Control+y'); await page.waitForTimeout(200);
    console.log(port, 'del redo', await sel());
    await ctx.close();
  }
  await browser.close();
})();
