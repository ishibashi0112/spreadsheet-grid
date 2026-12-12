const L = require('./lib.cjs');
(async () => {
  const { browser, page, logs } = await L.open({ path: '/', failRate: 0 });
  await L.waitForGrid(page);
  // 101 個の範囲(API)
  const n = await page.evaluate(() => {
    const rs = [];
    for (let i = 0; i < 105; i++) rs.push({ type: 'cell', range: { start: { row: i * 2, col: 3 }, end: { row: i * 2, col: 3 } } });
    window.__grid.selectRanges(rs);
    const got = window.__grid.getSelectionRanges();
    return [got.length, got[0].range.start.row, got.at(-1).range.start.row];
  });
  console.log('105 via API ->', n, 'bar', await L.bar(page));
  // Ctrl+クリックで 101 個目
  await page.evaluate(() => window.__grid.setScrollPosition({ top: 0, left: 0 }));
  await page.waitForTimeout(200);
  await L.clickCell(page, 3, 6, { mod: 'Control' });
  const m = await page.evaluate(() => { const g = window.__grid.getSelectionRanges(); return [g.length, JSON.stringify(g[0]), JSON.stringify(g.at(-1))]; });
  console.log('ctrl+click 101st ->', m);
  // Ctrl+ドラッグで列見出しをまたぐ
  await page.keyboard.press('Escape');
  await L.clickCell(page, 3, 3);
  const h5 = await page.locator('[role="columnheader"][aria-colindex="5"]').first().boundingBox();
  const h7 = await page.locator('[role="columnheader"][aria-colindex="7"]').first().boundingBox();
  await page.keyboard.down('Control');
  await page.mouse.move(h5.x + h5.width / 2 + 10, h5.y + h5.height / 2);
  await page.mouse.down();
  await page.mouse.move(h7.x + h7.width / 2, h7.y + h7.height / 2, { steps: 8 });
  await page.mouse.up();
  await page.keyboard.up('Control');
  console.log('ctrl+drag headers ->', JSON.stringify(await L.ranges(page)));
  // Ctrl+ドラッグで行番号をまたぐ
  const r5 = await page.locator('[role="row"][aria-rowindex="7"] [role="rowheader"]').first().boundingBox();
  const r9 = await page.locator('[role="row"][aria-rowindex="10"] [role="rowheader"]').first().boundingBox();
  await page.keyboard.down('Control');
  await page.mouse.move(r5.x + 20, r5.y + 10);
  await page.mouse.down();
  await page.mouse.move(r9.x + 20, r9.y + 10, { steps: 8 });
  await page.mouse.up();
  await page.keyboard.up('Control');
  console.log('ctrl+drag row headers ->', JSON.stringify(await L.ranges(page)), 'bar', await L.bar(page));
  // 保存(Delete の後)
  const r0 = await L.snapshotRows(page);
  await page.keyboard.press('Delete');
  await page.waitForTimeout(300);
  const unsaved1 = await page.evaluate(() => document.querySelectorAll('.ssg-body-cell--unsaved').length);
  console.log('after delete unsaved cells (rendered)', unsaved1, 'diff', L.diffRows(r0, await L.snapshotRows(page)).length);
  await page.getByRole('button', { name: 'Save' }).click();
  await page.waitForFunction(() => /Saved|failed/.test(document.querySelector('[role="status"]')?.textContent ?? ''), null, { timeout: 5000 });
  console.log('save:', await page.locator('[role="status"]').textContent(), 'unsaved after', await page.evaluate(() => document.querySelectorAll('.ssg-body-cell--unsaved').length), 'ranges', (await L.ranges(page)).length);
  console.log('\nlogs:\n' + logs.filter((l) => !l.includes('DevTools') && !l.includes('HMR')).join('\n'));
  await browser.close();
})();
