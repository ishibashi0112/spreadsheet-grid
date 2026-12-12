const L = require('./lib.cjs');
(async () => {
  const { browser, page, logs } = await L.open({ failRate: 0 });
  await L.waitForGrid(page);
  const before = await L.snapshotRows(page);
  await L.dragCells(page, [3, 5], [5, 5]);
  await L.dragCells(page, [9, 6], [11, 6], { mod: 'Control' });
  await page.keyboard.press('Delete');
  await page.waitForTimeout(300);
  console.log('after delete', L.diffRows(before, await L.snapshotRows(page)).length, 'active', await page.evaluate(() => document.activeElement?.className));
  console.log('ranges', JSON.stringify(await L.ranges(page)));
  // そのまま元に戻す
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(300);
  console.log('after undo (no click)', L.diffRows(before, await L.snapshotRows(page)).length, 'changes', await page.evaluate(() => window.__rowsChanges?.length));
  console.log('ranges', JSON.stringify(await L.ranges(page)));
  await page.keyboard.press('Control+y');
  await page.waitForTimeout(300);
  console.log('after redo', L.diffRows(before, await L.snapshotRows(page)).length, 'changes', await page.evaluate(() => window.__rowsChanges?.length));
  await L.clickCell(page, 20, 8);
  console.log('bar after click', await L.bar(page), 'ranges', JSON.stringify(await L.ranges(page)), 'active', await page.evaluate(() => document.activeElement?.className));
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(300);
  console.log('after undo (with click)', L.diffRows(before, await L.snapshotRows(page)).length, 'changes', await page.evaluate(() => window.__rowsChanges?.length));
  console.log('ranges', JSON.stringify(await L.ranges(page)));
  console.log('\nlogs:\n' + logs.filter((l) => !l.includes('DevTools') && !l.includes('HMR')).join('\n'));
  await browser.close();
})();
