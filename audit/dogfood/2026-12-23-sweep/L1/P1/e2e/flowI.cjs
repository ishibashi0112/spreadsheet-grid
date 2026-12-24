// Excel の TSV の貼り付け(既存の行・入力行・ページの末尾)
const { open, shot, clickCell, changes } = require('./lib.cjs');
const tsv = [
  ['SO-77001', '東京商事', '2026/12/05', 'P-1001', 'xx', '至急、大口', '1,200', '¥3,000', '999', '2026/12/10 9:30', '9:30', '承認済', '佐藤', '割引', '15', '備考A'],
  ['SO-77002', 'ない会社', '12/6', 'P-9999', 'xx', '贈答', '３０', '2500', '', '2026-12-11T14:00', '1430', '差戻し', '鈴木', '支払条件', '30日後払い', '"引用,"" あり"'],
].map((r) => r.join('\t')).join('\r\n') + '\r\n';
const pick = (page, ids) => page.evaluate((ids) => ids.map((id) => window.__app.rows().find((x) => x.id === id)), ids);
(async () => {
  const { browser, page, consoleMsgs } = await open();
  await page.evaluate(() => { window.__app.setEditMode('cell'); });
  const skipped = [];
  await clickCell(page, 'L000010', 'orderNo');
  await page.evaluate((t) => navigator.clipboard.writeText(t), tsv);
  await page.keyboard.press('Control+v');
  await page.waitForTimeout(600);
  console.log(JSON.stringify(await pick(page, ['L000010', 'L000011']), null, 0));
  console.log('changes', JSON.stringify(await changes(page)));
  await shot(page, 'I1-paste');
  // 2 行目のサーバー値(termValue 30日後払い → net30?)
  // ページの末尾(L000050 = 1 ページ目の最後)に 2 行貼る
  await clickCell(page, 'L000050', 'orderNo');
  await page.keyboard.press('Control+v');
  await page.waitForTimeout(600);
  const r = await pick(page, ['L000050', 'L000051']);
  console.log('page end', r.map((x) => x.orderNo + '/' + x.customer).join(' | '), JSON.stringify(await page.evaluate(() => window.__app.main().getPageInfo())));
  await shot(page, 'I2-page-end');
  console.log(consoleMsgs.join('\n'));
  await browser.close();
})();
