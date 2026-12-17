// ページをまたぐ置換 → 元に戻す → やり直す
const { open, shot, clickCell, changes } = require('./lib.cjs');
const info = (page) => page.evaluate(() => {
  const g = window.__app.main();
  const rows = window.__app.rows();
  return { page: g.getPageInfo().page, cnt分納可: rows.filter((r) => r.note === '分納可').length, cntOK: rows.filter((r) => r.note === '分納OK').length, sel: JSON.stringify(g.getSelectionRanges()), active: JSON.stringify(g.getState?.().activeCell ?? null) };
});
(async () => {
  const { browser, page, consoleMsgs } = await open();
  await page.evaluate(() => window.__app.setEditMode('cell'));
  await clickCell(page, 'L000001', 'orderNo');
  console.log('start', JSON.stringify(await info(page)));
  await page.keyboard.press('Control+h');
  await page.waitForTimeout(400);
  await shot(page, 'D1-find-open');
  const fe = await page.evaluate(() => ({ a: document.activeElement?.getAttribute('aria-label'), cls: document.activeElement?.className }));
  console.log('focus', JSON.stringify(fe));
  await page.keyboard.type('分納可');
  await page.waitForTimeout(800);
  const status = await page.evaluate(() => document.querySelector('.ssg-find-bar')?.textContent);
  console.log('find bar', status);
  // 置換の欄へ
  const repl = page.locator('.ssg-find-bar input').nth(1);
  await repl.click();
  await page.keyboard.type('分納OK');
  await shot(page, 'D2-replace-typed');
  // 次へ 3 回
  for (let i = 0; i < 3; i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(200); }
  console.log('after 3 replace', JSON.stringify(await info(page)), JSON.stringify((await changes(page)).cellCount));
  // すべて置換
  const btns = await page.locator('.ssg-find-bar button').allTextContents();
  console.log('buttons', JSON.stringify(btns));
  await page.locator('.ssg-find-bar button', { hasText: 'すべて置換' }).click();
  await page.waitForTimeout(1500);
  console.log('after replaceAll', JSON.stringify(await info(page)), JSON.stringify((await changes(page)).cellCount));
  await shot(page, 'D3-after-all');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(400);
  console.log('after undo', JSON.stringify(await info(page)), JSON.stringify((await changes(page)).cellCount));
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(400);
  console.log('after undo2', JSON.stringify(await info(page)), JSON.stringify((await changes(page)).cellCount));
  await clickCell(page, 'L000002', 'orderNo');
  await page.keyboard.press('Control+y');
  await page.waitForTimeout(400);
  console.log('after redo', JSON.stringify(await info(page)), JSON.stringify((await changes(page)).cellCount));
  await shot(page, 'D4-redo');
  console.log(consoleMsgs.join('\n'));
  await browser.close();
})();
