// changedOnly のまま入力行から行を足す
const { open, shot, changes } = require('./lib.cjs');
const state = (page) => page.evaluate(() => {
  const g = window.__app.main();
  return { pageInfo: g.getPageInfo(), counts: g.getRowCounts(), rowsLen: window.__app.rows().length,
    newRowAttr: [...document.querySelectorAll('[data-testid="orders-main"] [data-ssg-new-row]')].map((e) => e.getAttribute('data-ssg-new-row'))[0],
    bodyRows: [...document.querySelectorAll('[data-testid="orders-main"] .ssg-body-row[data-pane="left"]')].map((e) => e.getAttribute('data-row-key') + '|' + e.className.replace(/ssg-body-row/g, '').trim()).slice(0, 8),
    empty: document.querySelector('[data-testid="orders-main"] [class*="empty"]')?.textContent,
    active: document.activeElement?.className };
});
(async () => {
  const { browser, page, consoleMsgs } = await open();
  // 1) 変更の追跡モードで changedOnly
  await page.locator('[data-testid="orders-main"] [data-testid="changed-only"]').click();
  await page.waitForTimeout(500);
  console.log('track+changedOnly', JSON.stringify(await state(page)));
  await shot(page, 'B1-track-changedOnly');
  // 2) 差分モード
  await page.locator('[data-testid="orders-main"]').getByText('前回保存との差分').click();
  await page.waitForTimeout(800);
  console.log('diff+changedOnly', JSON.stringify(await state(page)));
  await shot(page, 'B2-diff-changedOnly');
  // 3) 行を追加ボタン → 入力行
  await page.locator('[data-testid="orders-main"]').getByRole('button', { name: '行を追加' }).click();
  await page.waitForTimeout(300);
  await page.keyboard.type('SO-90001');
  await page.keyboard.press('Tab');
  await page.waitForTimeout(200);
  console.log('after typing orderNo', JSON.stringify(await state(page)));
  await page.keyboard.type('東京');
  await page.waitForTimeout(400);
  await page.keyboard.press('Enter'); // 候補を選ぶ
  await page.waitForTimeout(300);
  await shot(page, 'B3-newrow-draft');
  await page.keyboard.press('Enter'); // 行にする?
  await page.waitForTimeout(500);
  console.log('after enter', JSON.stringify(await state(page)));
  console.log('changes', JSON.stringify(await changes(page)));
  await shot(page, 'B4-after-commit');
  // 2 行目
  await page.keyboard.type('SO-90002');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  console.log('after 2nd', JSON.stringify(await state(page)));
  console.log('changes', JSON.stringify(await changes(page)));
  await shot(page, 'B5-after-2nd');
  // changedOnly を外して戻す
  await page.locator('[data-testid="orders-main"] [data-testid="changed-only"]').click();
  await page.waitForTimeout(500);
  console.log('changedOnly off', JSON.stringify((await state(page)).pageInfo));
  await page.locator('[data-testid="orders-main"] [data-testid="changed-only"]').click();
  await page.waitForTimeout(500);
  console.log('changedOnly on', JSON.stringify(await state(page)));
  const added = await page.evaluate(() => window.__app.rows().filter((r) => r.id.startsWith('N')).map((r) => ({ id: r.id, orderNo: r.orderNo, customer: r.customer })));
  console.log('added rows in state', JSON.stringify(added));
  console.log(consoleMsgs.join('\n'));
  await browser.close();
})();
