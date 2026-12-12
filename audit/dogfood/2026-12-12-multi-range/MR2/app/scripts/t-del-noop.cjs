const L = require('./lib.cjs');
(async () => {
  const { browser, page, logs } = await L.open({ failRate: 0 });
  await L.waitForGrid(page);
  const cnt = () => page.evaluate(() => window.__rowsChanges?.length ?? 0);
  // 単一の範囲: Delete を 2 回
  await L.dragCells(page, [3, 5], [5, 5]);
  await page.keyboard.press('Delete');
  await page.waitForTimeout(200);
  console.log('after 1st delete rowsChanges', await cnt());
  await page.keyboard.press('Delete');
  await page.waitForTimeout(200);
  console.log('after 2nd delete rowsChanges', await cnt());
  const r = await L.snapshotRows(page);
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(200);
  console.log('1 undo restores?', L.diffRows(r, await L.snapshotRows(page)).length);
  // 複数の範囲: 片方だけ空
  await L.dragCells(page, [3, 5], [5, 5]);
  await page.keyboard.press('Delete');
  await page.waitForTimeout(200);
  await L.dragCells(page, [3, 6], [5, 6], { mod: 'Control' });
  const c0 = await cnt();
  await page.keyboard.press('Delete');
  await page.waitForTimeout(200);
  console.log('multi delete rowsChanges +', (await cnt()) - c0);
  // 全部空の複数範囲で Delete
  const c1 = await cnt();
  await page.keyboard.press('Delete');
  await page.waitForTimeout(200);
  console.log('multi delete on empty rowsChanges +', (await cnt()) - c1);
  await browser.close();
})();
