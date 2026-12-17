// 複数の範囲の Delete → 元に戻す → やり直す → getChanges
const { open, shot, cellBox, clickCell, changes } = require('./lib.cjs');
const vals = (page) => page.evaluate(() => {
  const r = window.__app.rows();
  const pick = (id) => { const x = r.find((q) => q.id === id); return { qty: x.qty, unitPrice: x.unitPrice, note: x.note, customer: x.customer }; };
  return { L3: pick('L000003'), L4: pick('L000004'), L8: pick('L000008'), L9: pick('L000009') };
});
const sel = (page) => page.evaluate(() => JSON.stringify(window.__app.main().getSelectionRanges()));
(async () => {
  const { browser, page, consoleMsgs } = await open();
  await page.evaluate(() => window.__app.setEditMode('cell'));
  await page.waitForTimeout(300);
  console.log('before', JSON.stringify(await vals(page)));
  // 範囲 1: L3-L4 qty..unitPrice をドラッグ
  const a = await cellBox(page, 'L000003', 'qty');
  const b = await cellBox(page, 'L000004', 'unitPrice');
  await page.mouse.move(a.x + 10, a.y + 10); await page.mouse.down();
  await page.mouse.move(b.x + 10, b.y + 10, { steps: 5 }); await page.mouse.up();
  // 範囲 2: Ctrl+ドラッグ L8-L9 customer
  const c = await cellBox(page, 'L000008', 'customer');
  const d = await cellBox(page, 'L000009', 'customer');
  await page.keyboard.down('Control');
  await page.mouse.move(c.x + 10, c.y + 10); await page.mouse.down();
  await page.mouse.move(d.x + 10, d.y + 10, { steps: 5 }); await page.mouse.up();
  await page.keyboard.up('Control');
  console.log('ranges', await sel(page));
  await shot(page, 'C1-multi');
  await page.keyboard.press('Delete');
  await page.waitForTimeout(300);
  console.log('after delete', JSON.stringify(await vals(page)), JSON.stringify(await changes(page)));
  await shot(page, 'C2-deleted');
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(300);
  console.log('after undo', JSON.stringify(await vals(page)), JSON.stringify(await changes(page)), await sel(page));
  await page.keyboard.press('Control+y');
  await page.waitForTimeout(300);
  console.log('after redo', JSON.stringify(await vals(page)), JSON.stringify(await changes(page)), await sel(page));
  await shot(page, 'C3-redo');
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(300);
  console.log('after undo2', JSON.stringify(await changes(page)));
  const bar = await page.evaluate(() => document.querySelector('[data-testid="orders-main"] .ssg-bottom-bar, [data-testid="orders-main"] [class*="bottom"]')?.textContent);
  console.log('bar', bar);
  console.log(consoleMsgs.join('\n'));
  await browser.close();
})();
