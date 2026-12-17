// 追跡 ↔ 差分 の切り替えで未保存が消えるか
const { open, shot, clickCell, changes } = require('./lib.cjs');
(async () => {
  const { browser, page, consoleMsgs } = await open();
  await page.evaluate(() => window.__app.setEditMode('cell'));
  await page.waitForTimeout(300);
  await clickCell(page, 'L000003', 'qty');
  await page.keyboard.type('42');
  await page.keyboard.press('Enter');
  await clickCell(page, 'L000005', 'note');
  await page.keyboard.type('memo');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  console.log('track', JSON.stringify(await changes(page)));
  await page.evaluate(() => window.__app.setViewMode('diff'));
  await page.waitForTimeout(800);
  console.log('diff', JSON.stringify(await changes(page)));
  await page.evaluate(() => window.__app.setViewMode('track'));
  await page.waitForTimeout(800);
  console.log('track again', JSON.stringify(await changes(page)));
  const marks = await page.evaluate(() => document.querySelectorAll('[data-testid="orders-main"] .ssg-body-cell--unsaved').length);
  console.log('unsaved marks', marks);
  await shot(page, 'B6-track-again');
  // 切り替えた後の編集
  await clickCell(page, 'L000004', 'qty');
  await page.keyboard.type('7');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  console.log('after another edit', JSON.stringify(await changes(page)));
  console.log(consoleMsgs.join('\n'));
  await browser.close();
})();
