// 保存を待つ間に打った値が消えないか(変更の追跡モード)
const { open, shot, clickCell, changes } = require('./lib.cjs');
const pick = (page, ids) => page.evaluate((ids) => ids.map((id) => { const r = window.__app.rows().find((x) => x.id === id); return [id, r.qty, r.note, r.unitPrice]; }), ids);
(async () => {
  const { browser, page, consoleMsgs } = await open();
  await page.evaluate(() => { window.__app.setEditMode('cell'); Object.assign(window.__api, { failRate: 0, minDelay: 2000, maxDelay: 2000 }); });
  await page.waitForTimeout(300);
  // 送る変更: L3 qty, L4 note(前後に空白 → サーバーが詰める)
  await clickCell(page, 'L000003', 'qty'); await page.keyboard.type('11'); await page.keyboard.press('Enter');
  await clickCell(page, 'L000004', 'note'); await page.keyboard.type('  前後に空白  '); await page.keyboard.press('Enter');
  await page.waitForTimeout(200);
  console.log('before save', JSON.stringify(await changes(page)), JSON.stringify(await pick(page, ['L000003', 'L000004'])));
  await page.locator('[data-testid="orders-main"] [data-testid="save"]').click();
  await page.waitForTimeout(300);
  // 待つ間: 送った行の別の列(L3 unitPrice)と、送ったセルそのもの(L4 note)と、別の行(L6 qty)
  await clickCell(page, 'L000003', 'unitPrice'); await page.keyboard.type('333'); await page.keyboard.press('Enter');
  await clickCell(page, 'L000004', 'note'); await page.keyboard.press('F2'); await page.keyboard.press('Control+a'); await page.keyboard.type('待つ間に直した'); await page.keyboard.press('Enter');
  await clickCell(page, 'L000006', 'qty'); await page.keyboard.type('66'); await page.keyboard.press('Enter');
  await page.waitForTimeout(100);
  console.log('during wait', JSON.stringify(await changes(page)), JSON.stringify(await pick(page, ['L000003', 'L000004', 'L000006'])));
  await page.waitForTimeout(2500);
  console.log('after save', JSON.stringify(await changes(page)), JSON.stringify(await pick(page, ['L000003', 'L000004', 'L000006'])));
  console.log('logs', JSON.stringify(await page.evaluate(() => window.__logs.slice(-4))));
  await shot(page, 'F1-after-save');
  // 失敗する保存
  await page.evaluate(() => { window.__api.failNext = true; });
  await page.locator('[data-testid="orders-main"] [data-testid="save"]').click();
  await page.waitForTimeout(2500);
  console.log('after failed save', JSON.stringify(await changes(page)));
  console.log('logs', JSON.stringify(await page.evaluate(() => window.__logs.slice(-2))));
  console.log(consoleMsgs.join('\n'));
  await browser.close();
})();
