// Excel のキー(2.0 で既定)
const { open, shot, cellBox, clickCell, changes } = require('./lib.cjs');
const rows = (page, ids, cols) => page.evaluate(({ ids, cols }) => ids.map((id) => { const r = window.__app.rows().find((x) => x.id === id); return cols.map((c) => JSON.stringify(r[c])).join(','); }), { ids, cols });
(async () => {
  const { browser, page, consoleMsgs } = await open();
  await page.evaluate(() => window.__app.setEditMode('cell'));
  await page.waitForTimeout(300);
  // Ctrl+D: L1..L4 の取引先・受注日(行の 1 つ目を下へ)
  const a = await cellBox(page, 'L000005', 'customer');
  const b = await cellBox(page, 'L000008', 'orderDate');
  await page.mouse.move(a.x + 10, a.y + 10); await page.mouse.down(); await page.mouse.move(b.x + 10, b.y + 10, { steps: 4 }); await page.mouse.up();
  await page.keyboard.press('Control+d');
  await page.waitForTimeout(300);
  console.log('Ctrl+D', JSON.stringify(await rows(page, ['L000005', 'L000006', 'L000007', 'L000008'], ['customer', 'orderDate'])));
  // Ctrl+; 受注日 / 納品日時 / 締め
  await clickCell(page, 'L000012', 'orderDate'); await page.keyboard.press('Control+;');
  await clickCell(page, 'L000012', 'deliveryAt'); await page.keyboard.press('Control+;');
  await clickCell(page, 'L000012', 'cutoff'); await page.keyboard.press('Control+;');
  await page.waitForTimeout(300);
  console.log('Ctrl+;', JSON.stringify(await rows(page, ['L000012'], ['orderDate', 'deliveryAt', 'cutoff'])));
  // Ctrl+Enter: 範囲を選んでエディタで打って Ctrl+Enter(備考)
  const c = await cellBox(page, 'L000014', 'note'); const d = await cellBox(page, 'L000017', 'note');
  await page.mouse.move(c.x + 10, c.y + 10); await page.mouse.down(); await page.mouse.move(d.x + 10, d.y + 10, { steps: 4 }); await page.mouse.up();
  await page.keyboard.press('F2'); await page.keyboard.press('Control+a'); await page.keyboard.type('bulk');
  await page.keyboard.press('Control+Enter');
  await page.waitForTimeout(300);
  console.log('Ctrl+Enter', JSON.stringify(await rows(page, ['L000014', 'L000015', 'L000016', 'L000017'], ['note'])));
  // Shift+Space → Delete
  await clickCell(page, 'L000020', 'note');
  await page.keyboard.press('Shift+Space');
  await page.waitForTimeout(200);
  console.log('Shift+Space sel', JSON.stringify(await page.evaluate(() => window.__app.main().getSelectionRanges())));
  // Ctrl+Space
  await page.keyboard.press('Control+Space');
  await page.waitForTimeout(200);
  console.log('Ctrl+Space sel', JSON.stringify(await page.evaluate(() => window.__app.main().getSelectionRanges())));
  // 元に戻す 3 回
  await page.keyboard.press('Escape');
  for (let i = 0; i < 4; i++) { await page.keyboard.press('Control+z'); await page.waitForTimeout(200); }
  console.log('after undo x4', JSON.stringify(await changes(page)));
  await shot(page, 'L1-excel');
  console.log(consoleMsgs.join('\n'));
  await browser.close();
})();
