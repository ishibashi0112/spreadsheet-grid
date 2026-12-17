const { open, shot, cellBox } = require('./lib.cjs');
const rows = (page, ids, cols) => page.evaluate(({ ids, cols }) => ids.map((id) => { const r = window.__app.rows().find((x) => x.id === id); return cols.map((c) => JSON.stringify(r[c])).join(','); }), { ids, cols });
const sel = (page) => page.evaluate(() => JSON.stringify(window.__app.main().getSelectionRanges()) + ' active=' + document.querySelector('[data-testid="orders-main"] .ssg-body-cell--active, [data-testid="orders-main"] [aria-selected][data-ssg-active]')?.closest('.ssg-body-row')?.getAttribute('data-row-key'));
(async () => {
  const { browser, page, consoleMsgs } = await open();
  await page.evaluate(() => window.__app.setEditMode('cell'));
  await page.waitForTimeout(300);
  for (const mode of ['F2', 'type']) {
    const c = await cellBox(page, 'L000014', 'note'); const d = await cellBox(page, 'L000017', 'note');
    await page.mouse.move(c.x + 10, c.y + 10); await page.mouse.down(); await page.mouse.move(d.x + 10, d.y + 10, { steps: 4 }); await page.mouse.up();
    console.log(mode, 'after drag', await sel(page));
    if (mode === 'F2') { await page.keyboard.press('F2'); await page.keyboard.press('Control+a'); await page.keyboard.type('bulk'); }
    else { await page.keyboard.type('zz'); }
    console.log(mode, 'editing', await sel(page));
    await page.keyboard.press('Control+Enter');
    await page.waitForTimeout(300);
    console.log(mode, 'Ctrl+Enter', JSON.stringify(await rows(page, ['L000014', 'L000015', 'L000016', 'L000017'], ['note'])), await sel(page));
  }
  // 行単位の編集の表での Ctrl+Enter
  await page.evaluate(() => window.__app.setEditMode('row'));
  await page.waitForTimeout(300);
  const c = await cellBox(page, 'L000024', 'note'); const d = await cellBox(page, 'L000027', 'note');
  await page.mouse.move(c.x + 10, c.y + 10); await page.mouse.down(); await page.mouse.move(d.x + 10, d.y + 10, { steps: 4 }); await page.mouse.up();
  await page.keyboard.type('rr');
  await page.keyboard.press('Control+Enter');
  await page.waitForTimeout(300);
  console.log('row mode Ctrl+Enter', JSON.stringify(await rows(page, ['L000024', 'L000025', 'L000026', 'L000027'], ['note'])), await page.evaluate(() => !!document.querySelector('.ssg-row-edit-strip')));
  console.log(consoleMsgs.join('\n'));
  await browser.close();
})();
