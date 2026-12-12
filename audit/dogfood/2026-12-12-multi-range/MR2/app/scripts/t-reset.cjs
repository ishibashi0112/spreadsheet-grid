const L = require('./lib.cjs');
const setup = async (page) => {
  await page.keyboard.press('Escape');
  await L.dragCells(page, [3, 5], [4, 5]);
  await L.dragCells(page, [7, 6], [8, 6], { mod: 'Control' });
};
(async () => {
  const { browser, page, logs } = await L.open({ failRate: 0 });
  await L.waitForGrid(page);
  // fill handle
  await setup(page);
  const fh = await page.evaluate(() => {
    const e = document.querySelector('[class*="fill-handle"]');
    if (!e) return null;
    const r = e.getBoundingClientRect();
    return { cls: e.className, x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  console.log('fill handle', JSON.stringify(fh));
  const lastBox = await L.cellBox(page, 8, 6);
  console.log('last range bottom-right cell', JSON.stringify(lastBox));
  if (fh) {
    const b = await L.snapshotRows(page);
    const target = await L.cellBox(page, 10, 6);
    await page.mouse.move(fh.x, fh.y);
    await page.mouse.down();
    await page.mouse.move(fh.x, target.y + target.height / 2, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(400);
    console.log('fill diff:\n  ' + L.diffRows(b, await L.snapshotRows(page)).join('\n  '));
    console.log('ranges after fill', JSON.stringify(await L.ranges(page)));
    await page.keyboard.press('Control+z');
    await page.waitForTimeout(300);
  }
  // arrow
  await setup(page);
  await page.keyboard.press('ArrowDown');
  console.log('after ArrowDown', JSON.stringify(await L.ranges(page)));
  await setup(page);
  await page.keyboard.press('Tab');
  console.log('after Tab', JSON.stringify(await L.ranges(page)));
  await setup(page);
  await page.keyboard.press('Shift+ArrowDown');
  console.log('after Shift+Down', JSON.stringify(await L.ranges(page)));
  await setup(page);
  await page.keyboard.press('Control+a');
  console.log('after Ctrl+A', JSON.stringify(await L.ranges(page)));
  // sort via state
  await setup(page);
  await page.evaluate(() => window.__grid.applyState({ sort: [{ columnKey: 'onHand', direction: 'desc' }] }));
  await page.waitForTimeout(400);
  console.log('after sort', JSON.stringify(await L.ranges(page)), 'bar', await L.bar(page));
  await page.evaluate(() => window.__grid.applyState({ sort: [] }));
  await page.waitForTimeout(300);
  // global filter
  await setup(page);
  await page.getByPlaceholder(/Filter all columns/i).fill('Osaka');
  await page.waitForTimeout(800);
  console.log('after filter', JSON.stringify(await L.ranges(page)), 'bar', await L.bar(page));
  await page.getByPlaceholder(/Filter all columns/i).fill('');
  await page.waitForTimeout(800);
  // undo restoring multi after plain click
  await setup(page);
  await page.keyboard.press('Delete');
  await page.waitForTimeout(200);
  await L.clickCell(page, 12, 8);
  console.log('after click', JSON.stringify(await L.ranges(page)));
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(300);
  console.log('after undo', JSON.stringify(await L.ranges(page)), 'bar', await L.bar(page));
  console.log('\nlogs:\n' + logs.filter((l) => !l.includes('DevTools') && !l.includes('HMR')).join('\n'));
  await browser.close();
})();
