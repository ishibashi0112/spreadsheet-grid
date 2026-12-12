const L = require('./lib.cjs');
(async () => {
  const { browser, context, page, logs } = await L.open({ mobile: true, width: 390, height: 844, scale: 2 });
  await L.waitForGrid(page);
  await page.screenshot({ path: '/tmp/dogfood-mr/MR2/shots/m-initial.png' });
  // タップ
  let b = await L.cellBox(page, 4, 5);
  console.log('cell box', JSON.stringify(b));
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  await page.waitForTimeout(200);
  console.log('after tap ranges', JSON.stringify(await L.ranges(page)), 'bar', await L.bar(page));
  // タップ + Ctrl(外付けキーボード)
  b = await L.cellBox(page, 6, 3);
  await page.keyboard.down('Control');
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  await page.keyboard.up('Control');
  await page.waitForTimeout(200);
  console.log('after ctrl+tap ranges', JSON.stringify(await L.ranges(page)));
  // ボタンで 2 列
  await page.getByTestId('select-stock').tap();
  await page.waitForTimeout(300);
  console.log('after selectRanges', JSON.stringify(await L.ranges(page)), 'bar', await L.bar(page));
  await page.screenshot({ path: '/tmp/dogfood-mr/MR2/shots/m-two-cols.png' });
  // 5 つの範囲
  await page.evaluate(() =>
    window.__grid.selectRanges([
      { type: 'cell', range: { start: { row: 0, col: 1 }, end: { row: 2, col: 2 } } },
      { type: 'cell', range: { start: { row: 4, col: 3 }, end: { row: 6, col: 3 } } },
      { type: 'row', startRow: 8, endRow: 9 },
      { type: 'cell', range: { start: { row: 11, col: 1 }, end: { row: 11, col: 1 } } },
      { type: 'cell', range: { start: { row: 1, col: 4 }, end: { row: 3, col: 4 } } },
    ]),
  );
  await page.waitForTimeout(300);
  console.log('5 ranges bar', await L.bar(page));
  const barInfo = await page.evaluate(() => {
    const bar = document.querySelector('.ssg-bar--bottom');
    const r = bar.getBoundingClientRect();
    const kids = [...bar.querySelectorAll('*')].filter((e) => e.children.length === 0 && e.textContent.trim()).map((e) => {
      const k = e.getBoundingClientRect();
      return { t: e.textContent.trim().slice(0, 40), x: Math.round(k.x), r: Math.round(k.right), y: Math.round(k.y), vis: k.right <= window.innerWidth + 1 };
    });
    return { bar: { x: r.x, w: r.width, h: r.height, sw: bar.scrollWidth }, kids, iw: window.innerWidth, docW: document.documentElement.scrollWidth };
  });
  console.log(JSON.stringify(barInfo, null, 0));
  await page.screenshot({ path: '/tmp/dogfood-mr/MR2/shots/m-five.png' });
  // 長押し(CDP の touch)
  const cdp = await context.newCDPSession(page);
  b = await L.cellBox(page, 6, 5);
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await page.waitForTimeout(900);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(400);
  const menu = await page.evaluate(() => [...document.querySelectorAll('[role="menuitem"]')].map((e) => e.textContent));
  console.log('long press menu', JSON.stringify(menu), 'ranges', (await L.ranges(page)).length);
  await page.screenshot({ path: '/tmp/dogfood-mr/MR2/shots/m-longpress.png' });
  if (menu.length) {
    // Copy from menu (non-joinable 5 ranges)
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
