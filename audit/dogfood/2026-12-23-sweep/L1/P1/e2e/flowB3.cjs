const { open, clickCell, changes } = require('./lib.cjs');
(async () => {
  const { browser, page, consoleMsgs } = await open();
  await page.evaluate(() => window.__app.setEditMode('cell'));
  await page.waitForTimeout(300);
  await clickCell(page, 'L000003', 'qty');
  await page.keyboard.type('42');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  console.log('track', JSON.stringify(await changes(page)));
  await page.evaluate(() => window.__app.setChangedOnly(true));
  await page.waitForTimeout(500);
  console.log('track changedOnly', JSON.stringify(await changes(page)));
  await page.evaluate(() => window.__app.setChangedOnly(false));
  await page.waitForTimeout(500);
  console.log('track changedOnly off', JSON.stringify(await changes(page)));
  // 色の切り替え(再描画)
  await page.getByText('ライト / ダーク').click();
  await page.waitForTimeout(500);
  console.log('after theme', JSON.stringify(await changes(page)));
  console.log(consoleMsgs.join('\n'));
  await browser.close();
})();
