const { open, snap, cellBox, cellText, clearLog } = require('./lib.cjs');
const short = (s, k) => JSON.stringify({ ae: s.ae, strip: s.strip && { l: s.strip.left, r: s.strip.right, t: s.strip.top, b: s.strip.bottom, vis: s.strip.visible, text: s.strip.text }, editing: s.editingRowKey, errs: s.errs, row: s.rows[k] && { hours: s.rows[k].hours, summary: s.rows[k].summary.slice(0, 40), status: s.rows[k].status }, log: s.log });
(async () => {
  const { browser, page, consoleMsgs } = await open('/', { mobile: true, dsf: 2 });
  await page.waitForTimeout(600);
  console.log('coarse?', await page.evaluate(() => matchMedia('(pointer: coarse)').matches), 'vw', await page.evaluate(() => innerWidth));
  await page.screenshot({ path: 'e2e/shots/14-m0.png' });
  // double tap on hours of row 2 (need hours visible: x)
  let b = await cellBox(page, 2, 'date');
  console.log('date cell box', b);
  await page.touchscreen.tap(b.x, b.y);
  await page.waitForTimeout(80);
  await page.touchscreen.tap(b.x, b.y);
  await page.waitForTimeout(400);
  let s = await snap(page, [2]);
  console.log('double tap date', short(s, 2));
  await page.screenshot({ path: 'e2e/shots/14-m1.png' });
  // Tab to member, then project, hours
  await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab');
  await page.waitForTimeout(300);
  s = await snap(page, [2]);
  console.log('tabbed to hours', short(s, 2));
  const fs = await page.evaluate(() => getComputedStyle(document.activeElement).fontSize);
  console.log('editor font-size', fs);
  await page.keyboard.press('Control+A');
  await page.keyboard.type('0');
  await page.waitForTimeout(100);
  await page.screenshot({ path: 'e2e/shots/14-m2.png' });
  // tap Save
  let save = await page.evaluate(() => { const r = document.querySelector('[data-ssg-row-edit-button=save]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, l: r.left, r: r.right }; });
  console.log('save button', save);
  await page.touchscreen.tap(save.x, save.y);
  await page.waitForTimeout(400);
  s = await snap(page, [2]);
  console.log('tap Save with hours 0', short(s, 2));
  await page.screenshot({ path: 'e2e/shots/14-m3.png' });
  // tap the error message
  const msg = await page.evaluate(() => { const m = document.querySelector('.ssg-row-edit-strip-messages button'); if (!m) return null; const r = m.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, l: r.left, r: r.right, w: r.width, h: r.height }; });
  console.log('message btn', msg);
  if (msg) { await page.touchscreen.tap(msg.x, msg.y); await page.waitForTimeout(300); console.log('tap message', short(await snap(page, [2]), 2)); }
  await page.keyboard.press('Control+A');
  await page.keyboard.type('6.5');
  save = await page.evaluate(() => { const r = document.querySelector('[data-ssg-row-edit-button=save]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.touchscreen.tap(save.x, save.y);
  await page.waitForTimeout(400);
  console.log('tap Save fixed', short(await snap(page, [2]), 2));
  await clearLog(page);
  // start edit, then tap another row -> save
  b = await cellBox(page, 4, 'date');
  await page.touchscreen.tap(b.x, b.y); await page.waitForTimeout(80); await page.touchscreen.tap(b.x, b.y);
  await page.waitForTimeout(300);
  console.log('dtap row4', short(await snap(page, [4]), 4), 'bar', await page.evaluate(() => document.querySelector('.ssg-bar--bottom').textContent), 'box', b);
  await page.screenshot({ path: 'e2e/shots/14-m3b.png' });
  await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab');
  await page.keyboard.press('Control+A'); await page.keyboard.type('3');
  b = await cellBox(page, 7, 'no') || await cellBox(page, 7, 'id');
  await page.touchscreen.tap(b.x, b.y);
  await page.waitForTimeout(400);
  console.log('tap other row', short(await snap(page, [4]), 4));
  // horizontal swipe: strip of an editing row while scrolled right
  await clearLog(page);
  b = await cellBox(page, 5, 'date');
  await page.touchscreen.tap(b.x, b.y); await page.waitForTimeout(80); await page.touchscreen.tap(b.x, b.y);
  await page.waitForTimeout(300);
  await page.evaluate(() => { document.querySelector('.ssg-scroll-container').scrollLeft = 600; });
  await page.waitForTimeout(300);
  console.log('scrolled right', short(await snap(page, [5]), 5));
  await page.screenshot({ path: 'e2e/shots/14-m4.png' });
  const cancel = await page.evaluate(() => { const r = document.querySelector('[data-ssg-row-edit-button=cancel]')?.getBoundingClientRect(); return r && { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  if (cancel) await page.touchscreen.tap(cancel.x, cancel.y);
  await page.waitForTimeout(300);
  console.log('tap Cancel', short(await snap(page, [5]), 5));
  console.log('CONSOLE\n' + consoleMsgs.filter((m) => !m.includes('DevTools') && !m.includes('HMR')).join('\n'));
  await browser.close();
})();
