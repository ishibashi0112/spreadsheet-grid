const { open } = require('../scripts/lib.cjs');
(async () => {
  const { browser, page } = await open('rowEdit=1&n=1000', { reducedMotion: 'reduce' });
  const ae = () => page.evaluate(() => { const a = document.activeElement; return `${a.tagName} ${a.getAttribute('aria-label') || a.getAttribute('data-ssg-row-edit-button') || a.className.slice(0, 18)}`; });
  const logs = () => page.evaluate(() => window.__rh3.log.filter((l) => l.kind !== 'fetched').map((l) => l.kind + ' ' + JSON.stringify(l.detail).slice(0, 100)));
  await page.evaluate(() => { const g = window.__rh3.gridRef.current; g.setActiveCell({ row: 12, col: 5 }); g.focus(); });
  await page.keyboard.press('F2'); await page.waitForTimeout(200);
  await page.keyboard.press('Control+a'); await page.keyboard.type('999');
  const box = await page.locator('.ssg-body-row--row-editing[data-pane=left] [data-ssg-col-key=id]').boundingBox();
  await page.mouse.click(box.x + 20, box.y + box.height / 2); await page.waitForTimeout(300);
  console.log('after clicking id cell of editing row:', await ae(), 'editing', await page.evaluate(() => !!document.querySelector('.ssg-row-edit-strip')));
  await page.keyboard.press('Control+z'); await page.waitForTimeout(300);
  console.log('after Ctrl+Z:', await ae(), 'editing', await page.evaluate(() => !!document.querySelector('.ssg-row-edit-strip')), 'amount', await page.evaluate(() => window.__rh3.getRows()[12].amount), JSON.stringify(await logs()));
  await browser.close();
})();
