const L = require('./lib.cjs');
(async () => {
  const { browser, context, page, logs } = await L.open({ mobile: true, width: 390, height: 844, scale: 2 });
  await L.waitForGrid(page);
  const cdp = await context.newCDPSession(page);
  let b = await L.cellBox(page, 4, 3);
  console.log('cell', JSON.stringify(b));
  await page.touchscreen.tap(b.x + 20, b.y + b.height / 2);
  await page.waitForTimeout(200);
  console.log('tap ranges', JSON.stringify(await L.ranges(page)));
  await page.evaluate(() =>
    window.__grid.selectRanges([
      { type: 'cell', range: { start: { row: 0, col: 1 }, end: { row: 2, col: 1 } } },
      { type: 'cell', range: { start: { row: 5, col: 0 }, end: { row: 6, col: 1 } } },
    ]),
  );
  await page.waitForTimeout(200);
  // 長押し(範囲の中)
  b = await L.cellBox(page, 3, 3);
  const x = b.x + 20, y = b.y + b.height / 2;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await page.waitForTimeout(1000);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(400);
  const menu = await page.evaluate(() => [...document.querySelectorAll('[role="menuitem"]')].map((e) => e.textContent));
  console.log('long press menu', JSON.stringify(menu), 'ranges', JSON.stringify(await L.ranges(page)));
  await page.screenshot({ path: '/tmp/dogfood-mr/MR2/shots/m-longpress.png' });
  if (menu.length) {
    await page.getByRole('menuitem', { name: /^Copy/ }).tap();
    await page.waitForTimeout(300);
    const notice = await page.evaluate(() => {
      const n = document.querySelector('.ssg-grid-notice');
      if (!n) return null;
      const r = n.getBoundingClientRect();
      return { t: n.textContent, x: r.x, r: r.right, y: r.y, b: r.bottom, iw: innerWidth };
    });
    console.log('notice after menu copy', JSON.stringify(notice));
    await page.screenshot({ path: '/tmp/dogfood-mr/MR2/shots/m-notice.png' });
  }
  console.log('\nlogs:\n' + logs.filter((l) => !l.includes('DevTools') && !l.includes('HMR')).join('\n'));
  await browser.close();
})();
