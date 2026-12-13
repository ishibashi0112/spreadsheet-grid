const { open } = require('./lib.cjs');
(async () => {
  const { browser, page } = await open(process.env.Q || 'rowEdit=1&n=1000', { reducedMotion: 'reduce' });
  await page.evaluate(() => { const g = window.__rh3.gridRef.current; g.setActiveCell({ row: 4, col: 4 }); g.focus(); });
  await page.keyboard.press('F2'); await page.waitForTimeout(300);
  console.log(await page.evaluate(() => [...document.querySelectorAll('.ssg-scroll-container [role]')].filter((e) => !['row', 'gridcell', 'columnheader', 'rowheader', 'rowgroup'].includes(e.getAttribute('role'))).map((e) => e.tagName + '.' + e.className.slice(0, 60) + ' role=' + e.getAttribute('role') + ' label=' + e.getAttribute('aria-label') + ' parent=' + e.parentElement.className.slice(0, 40) + '[' + e.parentElement.getAttribute('role') + ']')));
  await browser.close();
})();
