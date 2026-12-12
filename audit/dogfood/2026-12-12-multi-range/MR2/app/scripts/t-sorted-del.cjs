const L = require('./lib.cjs');
const keysAt = (page, rs) => page.evaluate((rs) => rs.map((r) => {
  const row = document.querySelector(`[role="row"][aria-rowindex="${r}"]`);
  return `${row.getAttribute('data-row-key')}=${row.parentElement && document.querySelector(`[role="row"][aria-rowindex="${r}"] [data-ssg-col-key="onHand"]`)?.textContent}`;
}), rs);
(async () => {
  const path = process.argv[2] ?? '/?sort=onHand.desc';
  const mode = process.argv[3] ?? 'cells';
  const { browser, page, logs } = await L.open({ path, failRate: 0 });
  await L.waitForGrid(page);
  console.log('shown', await keysAt(page, [2, 3, 4, 5, 6, 7]));
  if (mode === 'cells') {
    await L.clickCell(page, 2, 5);
    await L.clickCell(page, 4, 5, { mod: 'Control' });
    await L.clickCell(page, 6, 5, { mod: 'Control' });
  } else if (mode === 'api') {
    await page.evaluate(() => window.__grid.selectRanges([
      { type: 'cell', range: { start: { row: 0, col: 3 }, end: { row: 0, col: 3 } } },
      { type: 'cell', range: { start: { row: 2, col: 3 }, end: { row: 2, col: 3 } } },
      { type: 'cell', range: { start: { row: 4, col: 3 }, end: { row: 4, col: 3 } } },
    ]));
    await page.evaluate(() => window.__grid.focus());
  } else if (mode === 'other-col') {
    // 並べ替えの列ではない列を消す
    await L.clickCell(page, 2, 6);
    await L.clickCell(page, 4, 6, { mod: 'Control' });
    await L.clickCell(page, 6, 6, { mod: 'Control' });
  }
  console.log('ranges', JSON.stringify(await L.ranges(page)));
  const c0 = await page.evaluate(() => window.__rowsChanges?.length ?? 0);
  const b = await L.snapshotRows(page);
  await page.keyboard.press('Delete');
  await page.waitForTimeout(400);
  console.log('rowsChanges +', (await page.evaluate(() => window.__rowsChanges?.length ?? 0)) - c0);
  console.log('diff', L.diffRows(b, await L.snapshotRows(page)).join(' / '));
  console.log('shown after', await keysAt(page, [2, 3, 4, 5, 6, 7]));
  await browser.close();
})();
