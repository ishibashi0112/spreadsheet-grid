const { open, snap, cellText, cellBox, clearLog, rowRects } = require('./lib.cjs');
const short = (s) => JSON.stringify({ ae: s.ae, strip: s.strip && { text: s.strip.text, top: s.strip.top, bottom: s.strip.bottom, visible: s.strip.visible, hidden: s.strip.hidden }, editing: s.editingRowKey, errs: s.errs, rows: Object.fromEntries(Object.entries(s.rows).map(([k, r]) => [k, r && { hours: r.hours, summary: r.summary.slice(0, 30), status: r.status }])), log: s.log });
(async () => {
  const { browser, page, consoleMsgs } = await open('/');
  await page.waitForTimeout(500);
  let b;
  // L: strip near the bottom of the visible area -> above the row
  const vp = await page.evaluate(() => { const r = document.querySelector('.ssg-body-row[data-row-index]').closest('[class*=ssg]'); return null; });
  // find the last fully visible row
  const rects = await rowRects(page);
  const bottomBar = await page.evaluate(() => document.querySelector('.ssg-bar--bottom').getBoundingClientRect().top);
  const lastVisible = rects.center.filter((r) => r.top + r.h <= bottomBar - 2).pop();
  console.log('bottombar top', bottomBar, 'last visible row', lastVisible);
  b = await cellBox(page, lastVisible.key, 'hours');
  await page.mouse.dblclick(b.x, b.y);
  await page.waitForTimeout(250);
  let s = await snap(page, []);
  console.log('L1 strip for last visible row', JSON.stringify(s.strip), 'row top', lastVisible.top, 'row bottom', lastVisible.top + lastVisible.h);
  await page.screenshot({ path: 'e2e/shots/07-L1.png' });
  // scroll the grid down with wheel by 100px: strip follows the row
  await page.mouse.move(600, 400);
  await page.mouse.wheel(0, 100);
  await page.waitForTimeout(300);
  let rr = await page.evaluate((k) => document.querySelector(`.ssg-body-row[data-pane=center][data-row-key="${k}"]`)?.getBoundingClientRect().toJSON(), lastVisible.key);
  s = await snap(page, []);
  console.log('L2 after wheel 100', JSON.stringify(s.strip), 'row', rr && [rr.top, rr.bottom], 'ae', s.ae);
  await page.screenshot({ path: 'e2e/shots/07-L2.png' });
  await page.mouse.wheel(0, 1500);
  await page.waitForTimeout(400);
  s = await snap(page, []);
  rr = await page.evaluate((k) => document.querySelector(`.ssg-body-row[data-pane=center][data-row-key="${k}"]`)?.getBoundingClientRect().toJSON(), lastVisible.key);
  console.log('L3 after wheel 1500 (row out of view)', JSON.stringify(s.strip), 'row', rr && [rr.top, rr.bottom], 'ae', s.ae, 'editing', s.editingRowKey);
  await page.screenshot({ path: 'e2e/shots/07-L3.png' });
  await page.mouse.wheel(0, -1600);
  await page.waitForTimeout(400);
  s = await snap(page, []);
  console.log('L4 back', JSON.stringify(s.strip), 'ae', s.ae, 'editing', s.editingRowKey);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  await clearLog(page);

  // M: filter while editing with valid change: type into global filter
  b = await cellBox(page, 3, 'hours');
  await page.mouse.dblclick(b.x, b.y);
  await page.keyboard.press('Control+A');
  await page.keyboard.type('2');
  await page.waitForTimeout(100);
  const filter = page.getByPlaceholder('Filter all columns');
  await filter.click();
  await page.waitForTimeout(250);
  console.log('M1 click global filter (valid draft)', short(await snap(page, [3])));
  await clearLog(page);
  // N: invalid draft then filter so the row disappears
  b = await cellBox(page, 4, 'hours');
  await page.mouse.dblclick(b.x, b.y);
  await page.keyboard.press('Control+A');
  await page.keyboard.type('0');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(200);
  await filter.click();
  await page.waitForTimeout(200);
  console.log('N1 click filter with invalid draft', short(await snap(page, [4])));
  await page.keyboard.type('Planning', { delay: 30 });
  await page.waitForTimeout(800);
  const notices = await page.evaluate(() => [...document.querySelectorAll('[class*=notice]')].map((n) => n.textContent));
  console.log('N2 after filter excluded the row', short(await snap(page, [4])), 'notices', notices, 'filter value', await filter.inputValue());
  await page.screenshot({ path: 'e2e/shots/07-N2.png' });
  console.log('CONSOLE\n' + consoleMsgs.filter((m) => !m.includes('DevTools') && !m.includes('HMR')).join('\n'));
  await browser.close();
})();
