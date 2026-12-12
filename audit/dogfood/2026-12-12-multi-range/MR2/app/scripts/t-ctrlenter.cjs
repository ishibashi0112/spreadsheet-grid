const L = require('./lib.cjs');
(async () => {
  const { browser, page, logs } = await L.open({ failRate: 0 });
  await L.waitForGrid(page);
  await L.clickCell(page, 14, 5); // discontinued row 12 onHand
  await L.dragCells(page, [7, 6], [8, 6], { mod: 'Control' });
  await L.dragCells(page, [3, 5], [4, 5], { mod: 'Control' });
  let b = await L.snapshotRows(page);
  await page.keyboard.type('7');
  await page.waitForTimeout(150);
  console.log('editor open?', await page.evaluate(() => document.activeElement?.tagName + ' ' + document.activeElement?.className));
  await page.keyboard.press('Control+Enter');
  await page.waitForTimeout(300);
  console.log('Ctrl+Enter diff:\n  ' + L.diffRows(b, await L.snapshotRows(page)).join('\n  '));
  console.log('ranges', JSON.stringify(await L.ranges(page)), 'bar', await L.bar(page));
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(300);
  console.log('undo diff', L.diffRows(b, await L.snapshotRows(page)).length);
  // 文字の列と数の列を混ぜて Ctrl+Enter(数の列に文字)
  await L.clickCell(page, 3, 3);
  await L.clickCell(page, 3, 5, { mod: 'Control' });
  b = await L.snapshotRows(page);
  await page.keyboard.type('abc');
  await page.keyboard.press('Control+Enter');
  await page.waitForTimeout(300);
  console.log('mixed Ctrl+Enter (active=onHand, text abc) diff:\n  ' + L.diffRows(b, await L.snapshotRows(page)).join('\n  '));
  console.log('\nlogs:\n' + logs.filter((l) => !l.includes('DevTools') && !l.includes('HMR')).join('\n'));
  await browser.close();
})();
