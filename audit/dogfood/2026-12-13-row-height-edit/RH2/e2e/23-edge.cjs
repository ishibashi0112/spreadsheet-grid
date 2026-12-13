const { open, rowRects, checkContiguous } = require('./lib.cjs');
(async () => {
  const { browser, page, consoleMsgs } = await open('/variants/edge');
  await page.waitForTimeout(500);
  const r = await rowRects(page);
  console.log('center rows', JSON.stringify(r.center?.slice(0, 12)));
  console.log('contig', checkContiguous(r.center || []));
  const sh = await page.evaluate(() => { const s = document.querySelector('.ssg-scroll-container'); return { sh: s.scrollHeight, ch: s.clientHeight }; });
  console.log('scroll', sh);
  // scroll to row 7 (Infinity) and row 100
  for (const i of [6, 7, 100, 4999]) {
    await page.evaluate((i) => window.__lastGrid, i);
  }
  await page.screenshot({ path: 'e2e/shots/23-edge.png' });
  // keyboard nav down through rows
  await page.locator('.ssg-body-row[data-row-key="1"] [data-ssg-col-key="date"]').first().click();
  for (let k = 0; k < 9; k++) await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(200);
  const r2 = await rowRects(page);
  console.log('after down x9', JSON.stringify(r2.center?.slice(0, 14)), checkContiguous(r2.center || []));
  await page.keyboard.press('Control+End');
  await page.waitForTimeout(400);
  const r3 = await rowRects(page);
  const last = r3.center?.slice(-3);
  console.log('ctrl+end', JSON.stringify(last), checkContiguous(r3.center || []));
  await page.screenshot({ path: 'e2e/shots/23-edge-end.png' });
  console.log('CONSOLE', consoleMsgs.filter((m) => !m.includes('[HMR]') && !m.includes('Download the React DevTools')).join('\n'));
  await browser.close();
})();
