const L = require('./lib.cjs');
const menuItems = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('[role="menuitem"], [role="menuitemradio"]')].map(
      (e) => `${e.textContent.trim()}${e.getAttribute('aria-disabled') === 'true' || e.hasAttribute('disabled') ? ' (disabled)' : ''}`,
    ),
  );
(async () => {
  const { browser, page, logs } = await L.open({ failRate: 0 });
  await L.waitForGrid(page);
  // Ctrl+Enter
  await L.dragCells(page, [3, 5], [4, 5]);
  await L.dragCells(page, [7, 6], [8, 6], { mod: 'Control' });
  await L.clickCell(page, 14, 5, { mod: 'Control' }); // discontinued
  let b = await L.snapshotRows(page);
  await page.keyboard.type('7');
  await page.waitForTimeout(150);
  await page.keyboard.press('Control+Enter');
  await page.waitForTimeout(300);
  console.log('Ctrl+Enter diff:\n  ' + L.diffRows(b, await L.snapshotRows(page)).join('\n  '));
  console.log('ranges', JSON.stringify(await L.ranges(page)));
  // Ctrl+Enter の active cell が書けないセル(最後の範囲)= 打てない?
  // 右クリック(範囲の中)
  await page.keyboard.press('Escape');
  await L.dragCells(page, [3, 5], [4, 5]);
  await L.dragCells(page, [7, 6], [8, 6], { mod: 'Control' });
  let box = await L.cellBox(page, 3, 5);
  await page.mouse.click(box.x + 10, box.y + 10, { button: 'right' });
  await page.waitForTimeout(300);
  console.log('menu inside range:', JSON.stringify(await menuItems(page)));
  await page.screenshot({ path: '/tmp/dogfood-mr/MR2/shots/menu-inside.png' });
  // Clear contents
  b = await L.snapshotRows(page);
  await page.getByRole('menuitem', { name: /Clear contents/i }).click();
  await page.waitForTimeout(300);
  console.log('Clear contents diff:\n  ' + L.diffRows(b, await L.snapshotRows(page)).join('\n  '));
  console.log('ranges after clear', JSON.stringify(await L.ranges(page)));
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(300);
  console.log('undo diff count', L.diffRows(b, await L.snapshotRows(page)).length, 'ranges', JSON.stringify(await L.ranges(page)));
  // 右クリック(範囲の外)
  box = await L.cellBox(page, 12, 3);
  await page.mouse.click(box.x + 10, box.y + 10, { button: 'right' });
  await page.waitForTimeout(300);
  console.log('menu outside range:', JSON.stringify(await menuItems(page)));
  await page.keyboard.press('Escape');
  console.log('ranges after outside menu', JSON.stringify(await L.ranges(page)));
  // 行を削除(範囲にかかる行)
  box = await L.cellBox(page, 7, 6);
  await page.mouse.click(box.x + 10, box.y + 10, { button: 'right' });
  await page.waitForTimeout(300);
  const items = await menuItems(page);
  console.log('menu (2nd range):', JSON.stringify(items));
  const del = items.find((t) => /Delete/i.test(t));
  if (del && !del.includes('disabled')) {
    b = await L.snapshotRows(page);
    await page.getByRole('menuitem', { name: /Delete/i }).first().click();
    await page.waitForTimeout(300);
    const a = await L.snapshotRows(page);
    console.log('delete rows: length', b.length, '->', a.length, 'removed ids', b.filter((r) => !a.some((x) => x.id === r.id)).map((r) => r.id));
    await page.keyboard.press('Control+z');
    await page.waitForTimeout(300);
    console.log('undo len', (await L.snapshotRows(page)).length, 'ranges', JSON.stringify(await L.ranges(page)));
  }
  console.log('\nlogs:\n' + logs.filter((l) => !l.includes('DevTools') && !l.includes('HMR')).join('\n'));
  await browser.close();
})();
