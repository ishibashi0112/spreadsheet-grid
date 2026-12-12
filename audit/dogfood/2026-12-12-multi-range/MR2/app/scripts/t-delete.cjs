const L = require('./lib.cjs');
(async () => {
  const { browser, page, logs } = await L.open({ failRate: 0 });
  await L.waitForGrid(page);
  const r0 = await L.snapshotRows(page);
  await L.dragCells(page, [3, 5], [5, 5]); // onHand rows 1-3
  await L.dragCells(page, [9, 6], [11, 6], { mod: 'Control' }); // reserved rows 7-9
  await L.clickCell(page, 14, 5, { mod: 'Control' }); // row 12 onHand (discontinued)
  await L.clickCell(page, 17, 3, { mod: 'Control' }); // row 15 product
  console.log('ranges', JSON.stringify(await L.ranges(page)));
  console.log('bar', await L.bar(page));
  const before = await L.snapshotRows(page);
  console.log('row 12 status', before[12].status, 'row14 status', before[14].status);
  await page.keyboard.press('Delete');
  await page.waitForTimeout(300);
  const after = await L.snapshotRows(page);
  console.log('Delete diff:\n  ' + L.diffRows(before, after).join('\n  '));
  console.log('ranges after delete', JSON.stringify(await L.ranges(page)));
  console.log('rowsChanges count', await page.evaluate(() => window.__rowsChanges?.length));
  await page.screenshot({ path: '/tmp/dogfood-mr/MR2/shots/delete.png' });
  // 他の場所をクリックしてから元に戻す
  await L.clickCell(page, 20, 8);
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(300);
  const undone = await L.snapshotRows(page);
  console.log('Undo diff vs before:\n  ' + (L.diffRows(before, undone).join('\n  ') || '(none)'));
  console.log('ranges after undo', JSON.stringify(await L.ranges(page)));
  console.log('bar', await L.bar(page));
  await page.keyboard.press('Control+y');
  await page.waitForTimeout(300);
  const redone = await L.snapshotRows(page);
  console.log('Redo diff vs after:\n  ' + (L.diffRows(after, redone).join('\n  ') || '(none)'));
  console.log('ranges after redo', JSON.stringify(await L.ranges(page)));
  console.log('rowsChanges count', await page.evaluate(() => window.__rowsChanges?.length));
  // ctrl+shift+z
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(200);
  console.log('after second undo diff vs before:', L.diffRows(before, await L.snapshotRows(page)).length);
  console.log('\nlogs:\n' + logs.filter((l) => !l.includes('DevTools') && !l.includes('HMR')).join('\n'));
  await browser.close();
})();
