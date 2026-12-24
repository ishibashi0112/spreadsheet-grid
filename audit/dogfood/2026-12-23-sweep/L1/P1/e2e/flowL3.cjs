const { open, dragRange } = require('./lib.cjs');
const rows = (page, ids, cols) => page.evaluate(({ ids, cols }) => ids.map((id) => { const r = window.__app.rows().find((x) => x.id === id); return cols.map((c) => JSON.stringify(r[c])).join(','); }), { ids, cols });
(async () => {
  const { browser, page, consoleMsgs } = await open();
  // 行単位の編集(既定)で範囲を選んで打って Ctrl+Enter
  await dragRange(page, 'L000024', 'note', 'L000027', 'note');
  console.log('sel', JSON.stringify(await page.evaluate(() => window.__app.main().getSelectionRanges())));
  await page.keyboard.type('rr');
  await page.waitForTimeout(200);
  console.log('editing row', await page.evaluate(() => document.querySelector('[data-testid="orders-main"] .ssg-body-row--row-editing')?.getAttribute('data-row-key')));
  await page.keyboard.press('Control+Enter');
  await page.waitForTimeout(300);
  console.log('row mode Ctrl+Enter', JSON.stringify(await rows(page, ['L000024', 'L000025', 'L000026', 'L000027'], ['note'])), 'strip:', await page.evaluate(() => !!document.querySelector('.ssg-row-edit-strip')));
  console.log('sel after', JSON.stringify(await page.evaluate(() => window.__app.main().getSelectionRanges())));
  console.log(consoleMsgs.join('\n'));
  await browser.close();
})();
