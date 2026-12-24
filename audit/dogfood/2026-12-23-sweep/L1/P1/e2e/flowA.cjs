// 2 ページ目で行の編集中に見出しの欄の条件を変える
const { open, shot, clickCell, cellBox, appRows, changes } = require('./lib.cjs');
(async () => {
  const { browser, page, consoleMsgs } = await open();
  await page.evaluate(() => (window.__api.failRate = 0));
  await page.locator('[data-testid="orders-main"] button[aria-label="ページ 2"]').click();
  await page.waitForTimeout(300);
  // L000052 の数量をダブルクリック → 行の編集
  const b = await cellBox(page, 'L000052', 'qty');
  await page.mouse.dblclick(b.x + b.width / 2, b.y + b.height / 2);
  await page.waitForTimeout(200);
  await page.keyboard.press('Control+a');
  await page.keyboard.type('777');
  await page.keyboard.press('Tab'); // 単価へ
  await page.keyboard.type('1234');
  await page.waitForTimeout(200);
  await shot(page, 'A1-row-editing-p2');
  const before = await page.evaluate(() => window.__app.rows().find((r) => r.id === 'L000052'));
  console.log('before filter row', before.qty, before.unitPrice);
  // 品名の欄に「ギア」を打つ
  const hf = page.locator('[data-testid="orders-main"] [data-ssg-header-filter-key="productName"] input.ssg-header-filter-input');
  await hf.click();
  await page.waitForTimeout(200);
  await page.keyboard.type('ギア');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(700);
  await shot(page, 'A2-after-filter');
  const after = await page.evaluate(() => window.__app.rows().find((r) => r.id === 'L000052'));
  console.log('after filter row', after.qty, after.unitPrice, after.productName);
  console.log('changes', JSON.stringify(await changes(page)));
  const info = await page.evaluate(() => ({ page: window.__app.main().getPageInfo(), editing: !!document.querySelector('.ssg-body-row--row-editing'), strip: document.querySelector('.ssg-row-edit-strip')?.textContent, notice: [...document.querySelectorAll('[class*="notice"]')].map((e) => e.textContent) }));
  console.log(JSON.stringify(info));
  console.log('LOGS', JSON.stringify(await page.evaluate(() => window.__logs)));
  console.log(consoleMsgs.join('\n'));
  await browser.close();
})();
