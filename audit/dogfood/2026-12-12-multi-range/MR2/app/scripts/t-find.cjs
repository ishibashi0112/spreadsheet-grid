const L = require('./lib.cjs');
(async () => {
  const { browser, page, logs } = await L.open({ failRate: 0 });
  await L.waitForGrid(page);
  const rows = await L.snapshotRows(page);
  const countIn = (ids, re) => rows.filter((r) => ids.includes(r.id) && re.test(r.product)).map((r) => r.id);
  console.log('Ceramic in rows 1-9 ids:', countIn([1,2,3,4,5,6,7,8,9,10], /Ceramic/), 'total Ceramic', rows.filter((r) => /Ceramic/.test(r.product)).length);
  // B2:B7(rows 1-6)+ B8:B10(rows 7-9)... 離れた範囲: rows 0-2 と rows 5-7
  await L.dragCells(page, [2, 3], [4, 3]); // rows 0-2 product
  await L.dragCells(page, [7, 3], [9, 3], { mod: 'Control' }); // rows 5-7 product
  console.log('ranges', JSON.stringify(await L.ranges(page)));
  await page.keyboard.press('Control+h');
  await page.waitForTimeout(400);
  await page.keyboard.type('Ceramic');
  await page.waitForTimeout(600);
  const cb = page.getByRole('checkbox', { name: /In selection/i });
  console.log('checkbox found', await cb.count());
  await cb.check();
  await page.waitForTimeout(600);
  console.log('find bar text', await page.locator('[role="search"]').textContent());
  console.log('scope overlays', await page.evaluate(() => document.querySelectorAll('.ssg-find-scope-overlay').length));
  await page.screenshot({ path: '/tmp/dogfood-mr/MR2/shots/find-scope.png' });
  const replField = page.locator('[role="search"] input').nth(1);
  await replField.fill('Porcelain');
  const b = await L.snapshotRows(page);
  await page.getByRole('button', { name: /Replace all/i }).click();
  await page.waitForTimeout(1500);
  console.log('replace all diff:\n  ' + L.diffRows(b, await L.snapshotRows(page)).join('\n  '));
  console.log('find bar text', await page.locator('[role="search"]').textContent());
  console.log('\nlogs:\n' + logs.filter((l) => !l.includes('DevTools') && !l.includes('HMR')).join('\n'));
  await browser.close();
})();
