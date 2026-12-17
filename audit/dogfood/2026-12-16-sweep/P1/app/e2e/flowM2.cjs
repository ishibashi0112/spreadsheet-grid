const { open, dragRange, clickCell } = require('./lib.cjs');
(async () => {
  const { browser, page, consoleMsgs } = await open();
  await page.evaluate(() => window.__app.setEditMode('cell'));
  await dragRange(page, 'L000002', 'tags', 'L000004', 'unitPrice');
  await page.keyboard.press('Control+c');
  await page.waitForTimeout(400);
  console.log('plain', JSON.stringify(await page.evaluate(() => navigator.clipboard.readText())));
  const before = await page.evaluate(() => ['L000030', 'L000031', 'L000032', 'L000033'].map((id) => { const x = window.__app.rows().find((q) => q.id === id); return [id, x.tags.join('|'), x.qty, x.unitPrice].join('/'); }));
  await clickCell(page, 'L000030', 'tags');
  await page.keyboard.press('Control+v');
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => ['L000030', 'L000031', 'L000032', 'L000033'].map((id) => { const x = window.__app.rows().find((q) => q.id === id); return [id, x.tags.join('|'), x.qty, x.unitPrice].join('/'); }));
  console.log('before', JSON.stringify(before));
  console.log('after ', JSON.stringify(r));
  console.log(consoleMsgs.join('\n'));
  await browser.close();
})();
