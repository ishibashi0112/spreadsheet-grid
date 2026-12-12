const L = require('./lib.cjs');
(async () => {
  const { browser, page, logs } = await L.open({ width: 1100, height: 600, scale: 2, failRate: 0 });
  await L.waitForGrid(page);
  // 固定列(SKU)から中央へまたぐ範囲 + 重なる範囲 + 1 セル
  await L.dragCells(page, [3, 2], [6, 4]); // SKU..Warehouse rows 1-4
  await L.dragCells(page, [5, 3], [8, 5], { mod: 'Control' }); // overlapping
  await L.clickCell(page, 10, 6, { mod: 'Control' });
  await L.dragCells(page, [11, 2], [12, 3], { mod: 'Control' });
  await page.waitForTimeout(300);
  console.log('bar', await L.bar(page));
  await page.screenshot({ path: '/tmp/dogfood-mr/MR2/shots/v-light.png', clip: { x: 0, y: 100, width: 1100, height: 400 } });
  await page.getByRole('button', { name: 'Dark' }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: '/tmp/dogfood-mr/MR2/shots/v-dark.png', clip: { x: 0, y: 100, width: 1100, height: 400 } });
  // 横に流した先で足す
  await page.evaluate(() => window.__grid.setScrollPosition({ left: 400, top: 3000 }));
  await page.waitForTimeout(400);
  const rows = await page.evaluate(() => [...new Set([...document.querySelectorAll('[role="row"][aria-rowindex]')].map((r) => +r.getAttribute('aria-rowindex')))].sort((a, b) => a - b));
  const r = rows[Math.floor(rows.length / 2)];
  await L.clickCell(page, r, 9, { mod: 'Control' });
  await L.clickCell(page, r + 2, 2, { mod: 'Control' });
  console.log('after scrolled adds', JSON.stringify((await L.ranges(page)).slice(-2)), 'bar', await L.bar(page));
  await page.screenshot({ path: '/tmp/dogfood-mr/MR2/shots/v-dark-scrolled.png' });
  console.log('\nlogs:\n' + logs.filter((l) => !l.includes('DevTools') && !l.includes('HMR')).join('\n'));
  await browser.close();
})();
