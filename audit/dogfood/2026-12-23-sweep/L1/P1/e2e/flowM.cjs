// 書式つきのコピー + 見出し → 貼り戻し / メモ / 列のグループの開閉
const { open, shot, dragRange, clickCell, changes } = require('./lib.cjs');
(async () => {
  const { browser, page, consoleMsgs } = await open();
  await page.evaluate(() => window.__app.setEditMode('cell'));
  await dragRange(page, 'L000002', 'customer', 'L000004', 'qty');
  await page.keyboard.press('Control+c');
  await page.waitForTimeout(400);
  const items = await page.evaluate(async () => {
    const out = {};
    const its = await navigator.clipboard.read();
    for (const it of its) for (const t of it.types) out[t] = await (await it.getType(t)).text();
    return out;
  });
  console.log('types', Object.keys(items));
  console.log('plain', JSON.stringify(items['text/plain']));
  console.log('html', (items['text/html'] || '').replace(/style="[^"]*"/g, '').slice(0, 800));
  // 同じ文字を別の所へ貼り戻す(見出しは飛ばすはず)
  await clickCell(page, 'L000030', 'customer');
  await page.keyboard.press('Control+v');
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => ['L000029', 'L000030', 'L000031', 'L000032', 'L000033'].map((id) => { const x = window.__app.rows().find((q) => q.id === id); return [id, x.customer, x.orderDate, x.product, x.qty].join('/'); }));
  console.log('pasted back', JSON.stringify(r));
  // 1 セルのコピーには見出しを入れない
  await clickCell(page, 'L000005', 'note');
  await page.keyboard.press('Control+c');
  await page.waitForTimeout(300);
  console.log('single', JSON.stringify(await page.evaluate(() => navigator.clipboard.readText())));
  // 列のグループを閉じる(明細)→ 選択とアクティブセル
  await clickCell(page, 'L000005', 'tags');
  await page.locator('[data-testid="orders-main"] .ssg-col-group-cell', { hasText: '明細' }).locator('button').first().click();
  await page.waitForTimeout(400);
  console.log('after collapse sel', JSON.stringify(await page.evaluate(() => window.__app.main().getSelectionRanges())), JSON.stringify(await page.evaluate(() => window.__app.main().getState().closedColumnGroups)));
  await shot(page, 'M1-collapsed');
  // メモ: Shift+F2 → 打つ → Ctrl+Enter
  await clickCell(page, 'L000006', 'customer');
  await page.keyboard.press('Shift+F2');
  await page.waitForTimeout(500);
  await page.keyboard.type('memo-test');
  await page.keyboard.press('Control+Enter');
  await page.waitForTimeout(400);
  console.log('notes', JSON.stringify(await page.evaluate(() => window.__app.notes())));
  console.log(consoleMsgs.join('\n'));
  await browser.close();
})();
