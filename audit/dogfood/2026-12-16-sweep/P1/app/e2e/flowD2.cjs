// 元に戻す / やり直すのページ移動
const { open, shot, clickCell, changes } = require('./lib.cjs');
const info = (page) => page.evaluate(() => {
  const g = window.__app.main();
  return { page: g.getPageInfo().page, sel: JSON.stringify(g.getSelectionRanges()), L300: window.__app.rows().find((r) => r.id === 'L000256').note };
});
(async () => {
  const { browser, page, consoleMsgs } = await open();
  await page.evaluate(() => window.__app.setEditMode('cell'));
  await page.evaluate(() => window.__app.main().setPage(5));
  await page.waitForTimeout(300);
  await clickCell(page, 'L000256', 'qty');
  await page.keyboard.type('99'); await page.keyboard.press('Enter');
  await page.waitForTimeout(200);
  console.log('edited', JSON.stringify(await info(page)));
  await page.locator('nav.ssg-pager button[aria-label="ページ 1"]').click();
  await page.waitForTimeout(300);
  await clickCell(page, 'L000003', 'orderNo');
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(400);
  console.log('after undo', JSON.stringify(await info(page)));
  await page.locator('nav.ssg-pager button[aria-label="ページ 1"]').click();
  await page.waitForTimeout(300);
  await clickCell(page, 'L000003', 'orderNo');
  await page.keyboard.press('Control+y');
  await page.waitForTimeout(400);
  console.log('after redo', JSON.stringify(await info(page)));
  const vis = await page.evaluate(() => { const c = document.querySelector('[data-testid="orders-main"] .ssg-body-row[data-row-key="L000256"] [data-ssg-col-key="qty"]'); if (!c) return null; const r = c.getBoundingClientRect(); return [r.top, r.bottom, c.textContent]; });
  console.log('cell visible', JSON.stringify(vis));
  await shot(page, 'D5-redo-page');
  console.log(consoleMsgs.join('\n'));
  await browser.close();
})();
