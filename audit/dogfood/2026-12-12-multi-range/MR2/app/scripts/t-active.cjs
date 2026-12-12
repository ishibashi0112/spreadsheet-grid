const L = require('./lib.cjs');
const ac = (page) => page.evaluate(() => JSON.stringify(window.__grid.getActiveCell?.() ?? null));
(async () => {
  const { browser, page } = await L.open({ path: process.argv[2] ?? '/', failRate: 0 });
  await L.waitForGrid(page);
  const scrollTop = () => page.evaluate(() => document.querySelector('.ssg-scroll-container')?.scrollTop);
  await L.clickCell(page, 12, 3);
  console.log('click row10: active', await ac(page), 'bar', (await L.bar(page)).match(/Cell \S+/)?.[0]);
  await L.clickHeader(page, 6);
  console.log('header click E: active', await ac(page), 'bar', (await L.bar(page)).match(/Cell \S+/)?.[0]);
  await L.clickCell(page, 12, 3);
  await page.evaluate(() => window.__grid.selectRanges([{ type: 'col', startCol: 3, endCol: 3 }, { type: 'col', startCol: 4, endCol: 4 }]));
  console.log('selectRanges [D,E]: active', await ac(page), 'bar', (await L.bar(page)).match(/Cell \S+/)?.[0]);
  await L.clickCell(page, 12, 3);
  await page.evaluate(() => window.__grid.selectRanges([{ type: 'row', startRow: 3, endRow: 4 }]));
  console.log('selectRanges [row 4:5]: active', await ac(page), 'bar', (await L.bar(page)).match(/Cell \S+/)?.[0]);
  // scrollIntoView on far range
  await page.evaluate(() => window.__grid.selectRanges([{ type: 'cell', range: { start: { row: 5000, col: 6 }, end: { row: 5002, col: 7 } } }], { scrollIntoView: true }));
  await page.waitForTimeout(300);
  console.log('scrollIntoView far: scrollTop', await scrollTop(), 'active', await ac(page), 'aria-selected', (await L.selectedCells(page)).length);
  await browser.close();
})();
