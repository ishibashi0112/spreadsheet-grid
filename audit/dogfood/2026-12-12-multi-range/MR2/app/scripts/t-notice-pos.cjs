const L = require('./lib.cjs');
(async () => {
  const mobile = process.argv[2] === 'mobile';
  const { browser, page } = await L.open({ path: '/', mobile, width: mobile ? 390 : 1280, height: mobile ? 700 : 800, failRate: 0 });
  await L.waitForGrid(page);
  const vis = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('[role="row"][aria-rowindex]')];
    const grid = document.querySelector('.ssg-scroll-container').getBoundingClientRect();
    const inView = rows.filter((r) => { const b = r.getBoundingClientRect(); return b.top >= grid.top + 40 && b.bottom <= grid.bottom; });
    return inView.map((r) => +r.getAttribute('aria-rowindex') - 2);
  });
  const lastRow = Math.max(...vis);
  const cases = [
    ['top-left', 0, 1],
    ['bottom', lastRow, 3],
    ['right edge', 2, 7],
    ['bottom-right', lastRow, 7],
  ];
  for (const [name, row, col] of cases) {
    await page.evaluate(({ row, col }) => {
      window.__grid.selectRanges([
        { type: 'cell', range: { start: { row: 0, col: 0 }, end: { row: 0, col: 0 } } },
        { type: 'cell', range: { start: { row, col }, end: { row, col } } },
      ]);
      window.__grid.focus();
    }, { row: row === 0 ? 1 : row, col });
    await page.keyboard.press('Control+c');
    await page.waitForTimeout(250);
    const n = await page.evaluate(() => {
      const e = document.querySelector('.ssg-grid-notice');
      if (!e) return null;
      const r = e.getBoundingClientRect();
      const g = document.querySelector('.ssg-scroll-container').getBoundingClientRect();
      const a = document.querySelector('.ssg-active-cell, [class*="active-cell"]')?.getBoundingClientRect();
      return { l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom), gridR: Math.round(g.right), gridB: Math.round(g.bottom), vw: innerWidth, vh: innerHeight, active: a && { l: Math.round(a.left), b: Math.round(a.bottom), t: Math.round(a.top) } };
    });
    console.log(mobile ? 'mobile' : 'desktop', name, JSON.stringify(n));
    await page.screenshot({ path: `/tmp/dogfood-mr/MR2/shots/notice-${mobile ? 'm' : 'd'}-${name.replace(' ', '-')}.png` });
    await page.waitForTimeout(3700);
  }
  await browser.close();
})();
