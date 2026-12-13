const { open, snap, cellBox, clearLog } = require('./lib.cjs');
const short = (s) => JSON.stringify({ ae: s.ae, editing: s.editingRowKey, r2: s.rows[2]?.hours, r3: s.rows[3]?.hours, log: s.log });
(async () => {
  const { browser, page } = await open('/');
  await page.waitForTimeout(400);
  console.log(await page.evaluate(() => [...document.querySelector('.ssg-root').querySelectorAll(':scope > *, .ssg-shell > *')].map((e) => e.className).join('\n')));
  // first save an edit on row 3 so history is non-empty
  let b = await cellBox(page, 3, 'hours');
  await page.mouse.dblclick(b.x, b.y);
  await page.keyboard.press('Control+A'); await page.keyboard.type('3'); await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  await clearLog(page);
  b = await cellBox(page, 2, 'hours');
  await page.mouse.dblclick(b.x, b.y);
  await page.keyboard.press('Control+A'); await page.keyboard.type('4');
  await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab');
  await page.waitForTimeout(100);
  console.log('focus', (await snap(page, [2, 3])).ae);
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(300);
  console.log('ctrl+z on Save with history', short(await snap(page, [2, 3])));
  // in status field (no typing)
  await page.keyboard.press('Shift+Tab');
  await page.waitForTimeout(100);
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(300);
  console.log('ctrl+z in status field with history', short(await snap(page, [2, 3])));
  // handle undo() while editing
  const r = await page.evaluate(() => { const g = window.__rh2.grid(); return typeof g.undo === 'function' ? (g.undo(), 'called') : 'no undo'; });
  await page.waitForTimeout(300);
  console.log('handle.undo()', r, short(await snap(page, [2, 3])));
  await browser.close();
})();
