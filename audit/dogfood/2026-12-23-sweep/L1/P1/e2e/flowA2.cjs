// 行の編集が検査を通らない状態で、見出しの欄 / ページ送り を操作
const { open, shot, cellBox, changes } = require('./lib.cjs');
(async () => {
  const { browser, page, consoleMsgs } = await open();
  await page.locator('[data-testid="orders-main"] button[aria-label="ページ 2"]').click();
  await page.waitForTimeout(300);
  let b = await cellBox(page, 'L000052', 'qty');
  await page.mouse.dblclick(b.x + b.width / 2, b.y + b.height / 2);
  await page.keyboard.press('Control+a');
  await page.keyboard.type('555');
  await page.keyboard.press('Tab');
  // 受注番号を空にする(左へ戻る)
  b = await cellBox(page, 'L000052', 'orderNo');
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await page.waitForTimeout(150);
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Tab');
  await page.waitForTimeout(150);
  // ページ 3 を押す
  await page.locator('[data-testid="orders-main"] button[aria-label="ページ 3"]').click();
  await page.waitForTimeout(400);
  let info = await page.evaluate(() => ({ page: window.__app.main().getPageInfo().page, editing: !!document.querySelector('.ssg-body-row--row-editing'), strip: document.querySelector('.ssg-row-edit-strip')?.innerText }));
  console.log('after page3 click', JSON.stringify(info));
  await shot(page, 'A3-invalid-page-click');
  // 見出しの欄に打つ
  const hf = page.locator('[data-testid="orders-main"] [data-ssg-header-filter-key="productName"] input.ssg-header-filter-input');
  await hf.click();
  await page.keyboard.type('ギア');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(800);
  info = await page.evaluate(() => ({ page: window.__app.main().getPageInfo(), editing: !!document.querySelector('.ssg-body-row--row-editing'), strip: document.querySelector('.ssg-row-edit-strip')?.innerText, focus: document.activeElement?.className, notices: [...document.querySelectorAll('[class*="ssg-notice"],[class*="gridNotice"],[class*="ssg-grid-notice"]')].map((e) => e.className + ':' + e.textContent) }));
  console.log('after header filter', JSON.stringify(info));
  const row = await page.evaluate(() => window.__app.rows().find((r) => r.id === 'L000052'));
  console.log('row', row.orderNo, row.qty);
  console.log('changes', JSON.stringify(await changes(page)));
  await shot(page, 'A4-invalid-header-filter');
  console.log(consoleMsgs.join('\n'));
  await browser.close();
})();
