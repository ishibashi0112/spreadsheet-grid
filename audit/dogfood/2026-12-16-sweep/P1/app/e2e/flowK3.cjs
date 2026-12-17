const { open, shot, cellBox } = require('./lib.cjs');
const st = (page) => page.evaluate(() => ({ active: document.activeElement?.getAttribute('aria-label') ?? (document.activeElement?.tagName + '.' + document.activeElement?.className), editingRow: document.querySelector('[data-testid="orders-main"] .ssg-body-row--row-editing')?.getAttribute('data-row-key') ?? null, strip: !!document.querySelector('[data-testid="orders-main"] .ssg-row-edit-strip'), lists: document.querySelectorAll('[role="listbox"]').length }));
(async () => {
  const { browser, page, consoleMsgs } = await open();
  const r = async (col) => {
    const b = await cellBox(page, 'L000010', col);
    await page.mouse.dblclick(b.x + 20, b.y + 10);
    await page.waitForTimeout(400);
    const s0 = await st(page);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    const s1 = await st(page);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    const s2 = await st(page);
    console.log(col, JSON.stringify(s0), '| Esc1', JSON.stringify(s1), '| Esc2', JSON.stringify(s2));
    if (s2.strip) { await page.keyboard.press('Escape'); await page.waitForTimeout(200); }
  };
  for (const col of ['note', 'qty', 'customer', 'termKind', 'tags', 'orderDate', 'deliveryAt', 'cutoff']) await r(col);
  console.log(consoleMsgs.join('\n'));
  await browser.close();
})();
