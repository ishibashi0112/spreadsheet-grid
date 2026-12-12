const L = require('./lib.cjs');
(async () => {
  const { browser, page, logs } = await L.open({ path: '/no-feature' });
  await L.waitForGrid(page);
  console.log('--- after load logs:\n' + logs.join('\n'));
  await L.clickCell(page, 3, 5);
  await L.clickCell(page, 6, 6, { mod: 'Control' });
  console.log('ranges after ctrl+click', JSON.stringify(await L.ranges(page)));
  console.log('aria-selected', (await L.selectedCells(page)).join(' '));
  console.log('bar', await page.locator('.ssg-bar--bottom').textContent());
  await L.dragCells(page, [8, 3], [10, 4], { mod: 'Control' });
  console.log('ranges after ctrl+drag', JSON.stringify(await L.ranges(page)));
  const sr = await page.evaluate(() => {
    window.__grid.selectRanges([
      { type: 'col', startCol: 1, endCol: 1 },
      { type: 'col', startCol: 3, endCol: 3 },
    ]);
    return window.__grid.getSelectionRanges();
  });
  console.log('selectRanges ->', JSON.stringify(sr));
  await page.waitForTimeout(200);
  console.log('bar', await page.locator('.ssg-bar--bottom').textContent());
  await page.screenshot({ path: '/tmp/dogfood-mr/MR2/shots/nofeature.png' });
  console.log('--- all logs:\n' + logs.join('\n'));
  await browser.close();
})();
