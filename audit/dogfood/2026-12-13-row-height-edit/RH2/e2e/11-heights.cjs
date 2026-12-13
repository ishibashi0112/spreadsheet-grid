const { open, snap, cellBox, clearLog, rowRects, checkContiguous } = require('./lib.cjs');
const topRows = async (page) => { const r = await rowRects(page); return r.center.filter((x) => x.top >= 170).slice(0, 4).map((x) => `${x.key}:${x.h}@${x.top}`).join(' '); };
(async () => {
  const { browser, page, consoleMsgs } = await open('/');
  await page.waitForTimeout(500);
  await page.evaluate(() => window.__rh2.grid().scrollToRow(300, { align: 'start' }));
  await page.waitForTimeout(400);
  console.log('before', await topRows(page), 'scrollTop', await page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollTop));
  // switch to cell mode so setCellValues writes immediately
  await page.selectOption('[data-testid=edit-mode]', 'cell');
  await page.waitForTimeout(200);
  // make rows 10..30 (above the screen) long
  const long = 'Long text '.repeat(20);
  const res = await page.evaluate((long) => window.__rh2.grid().setCellValues(Array.from({ length: 20 }, (_, i) => ({ rowKey: 10 + i, columnKey: 'summary', value: long }))), long);
  await page.waitForTimeout(500);
  console.log('setCellValues', JSON.stringify({ written: res.written, skipped: res.skipped.length }));
  console.log('after above grew', await topRows(page), 'scrollTop', await page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollTop));
  // density switch -> compact (function changes)
  await page.selectOption('[data-testid=density]', 'compact');
  await page.waitForTimeout(500);
  console.log('after compact', await topRows(page), 'scrollTop', await page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollTop));
  await page.selectOption('[data-testid=density]', 'auto');
  await page.waitForTimeout(500);
  console.log('after auto', await topRows(page));
  const rr = await rowRects(page);
  console.log('contig', checkContiguous(rr.center), checkContiguous(rr.left));
  // sort by summary via applyState while scrolled
  // cell mode validateRow: paste invalid hours into 3 rows (one valid)
  await clearLog(page);
  await page.evaluate(() => window.__rh2.grid().scrollToRow(0));
  await page.waitForTimeout(300);
  let b = await cellBox(page, 2, 'hours');
  await page.mouse.click(b.x, b.y);
  await page.evaluate(() => navigator.clipboard.writeText('0\n5\n0'));
  await page.keyboard.press('Control+v');
  await page.waitForTimeout(400);
  const notice = await page.evaluate(() => [...document.querySelectorAll('[class*=notice]')].map((n) => n.textContent));
  const s = await snap(page, [2, 3, 4]);
  console.log('paste 0/5/0', JSON.stringify(Object.values(s.rows).map((r) => r.hours)), 'notice', notice, 'log', s.log);
  await page.screenshot({ path: 'e2e/shots/11-paste-notice.png' });
  // Delete on summary of a Submitted row (summary required) -> blocked
  await clearLog(page);
  await page.keyboard.press('Escape');
  b = await cellBox(page, 6, 'summary');
  await page.mouse.click(b.x, b.y);
  await page.keyboard.press('Delete');
  await page.waitForTimeout(400);
  const notice2 = await page.evaluate(() => [...document.querySelectorAll('[class*=notice]')].map((n) => n.textContent));
  const s2 = await snap(page, [6]);
  console.log('Delete summary row6', JSON.stringify(s2.rows[6].summary.slice(0, 20)), 'status', s2.rows[6].status, 'notice', notice2, 'log', s2.log);
  // setCellValues invalid
  const r2 = await page.evaluate(() => window.__rh2.grid().setCellValues([{ rowKey: 7, columnKey: 'hours', value: 0 }, { rowKey: 8, columnKey: 'hours', value: 3 }]));
  console.log('setCellValues invalid', JSON.stringify(r2));
  console.log('CONSOLE\n' + consoleMsgs.filter((m) => !m.includes('DevTools') && !m.includes('HMR')).join('\n'));
  await browser.close();
})();
