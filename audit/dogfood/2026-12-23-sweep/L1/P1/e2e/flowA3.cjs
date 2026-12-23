const { open, shot, cellBox } = require('./lib.cjs');
(async () => {
  const { browser, page } = await open();
  await page.locator('[data-testid="orders-main"] button[aria-label="ページ 2"]').click();
  await page.waitForTimeout(300);
  let b = await cellBox(page, 'L000052', 'orderNo');
  await page.mouse.dblclick(b.x + b.width / 2, b.y + b.height / 2);
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Tab');
  await page.waitForTimeout(200);
  const hf = page.locator('[data-testid="orders-main"] [data-ssg-header-filter-key="productName"] input.ssg-header-filter-input');
  await hf.click();
  await page.waitForTimeout(300);
  const st = await page.evaluate(() => ({ active: document.activeElement?.outerHTML.slice(0, 200), hfFocused: document.activeElement?.classList.contains('ssg-header-filter-input') }));
  console.log(JSON.stringify(st));
  await shot(page, 'A5-after-click-hf-invalid');
  await browser.close();
})();
