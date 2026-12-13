const { open, snap, cellBox, clearLog } = require('./lib.cjs');
const short = (s) => JSON.stringify({ ae: s.ae, editing: s.editingRowKey, hours: s.rows[2]?.hours, log: s.log });
(async () => {
  const { browser, page } = await open('/');
  await page.waitForTimeout(400);
  const start = async () => {
    const b = await cellBox(page, 2, 'hours');
    await page.mouse.dblclick(b.x, b.y);
    await page.keyboard.press('Control+A');
    await page.keyboard.type('4');
    await page.waitForTimeout(100);
  };
  console.log('strip parent chain', await page.evaluate(() => 'n/a'));
  // 1 in field with typing
  await start();
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(200);
  console.log('1 ctrl+z in hours field after typing', short(await snap(page, [2])));
  console.log('  hours input value', await page.evaluate(() => document.activeElement.value));
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(200);
  console.log('1b second ctrl+z', short(await snap(page, [2])), await page.evaluate(() => document.activeElement.value));
  console.log('  strip ancestors', await page.evaluate(() => { let e = document.querySelector('.ssg-row-edit-strip'); const out = []; while (e) { out.push(e.className && String(e.className).split(' ')[0]); e = e.parentElement; } return out.join(' < '); }));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  await clearLog(page);
  // 2 Cancel button focus then Escape
  await start();
  await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab');
  await page.waitForTimeout(100);
  console.log('2 focus', (await snap(page, [2])).ae);
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(200);
  console.log('2 ctrl+z on Cancel', short(await snap(page, [2])));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  console.log('2 Esc on Cancel btn', short(await snap(page, [2])));
  await clearLog(page);
  // 3 Space on Save button
  await start();
  await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab');
  await page.keyboard.press('Space');
  await page.waitForTimeout(300);
  console.log('3 Space on Save', short(await snap(page, [2])));
  await browser.close();
})();
