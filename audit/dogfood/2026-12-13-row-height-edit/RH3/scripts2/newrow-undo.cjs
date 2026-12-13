const { open } = require('../scripts/lib.cjs');
(async () => {
  const { browser, page, consoleMsgs } = await open('rowEdit=1&n=1000&newRow=1', { reducedMotion: 'reduce' });
  const ae = () => page.evaluate(() => { const a = document.activeElement; return `${a.tagName} ${a.getAttribute('aria-label') || a.getAttribute('data-ssg-row-edit-button') || a.className.slice(0, 18)} val=${a.value ?? ''}`; });
  const logs = () => page.evaluate(() => { const l = window.__rh3.log.filter((l) => l.kind !== 'fetched').map((l) => l.kind + ' ' + JSON.stringify(l.detail).slice(0, 120)); window.__rh3.log.length = 0; return l; });
  const strip = () => page.evaluate(() => !!document.querySelector('.ssg-row-edit-strip'));
  // 1) 帯のボタンにフォーカスして Ctrl+Z
  await page.evaluate(() => { const g = window.__rh3.gridRef.current; g.setActiveCell({ row: 10, col: 6 }); g.focus(); });
  await page.waitForTimeout(150);
  await page.keyboard.press('F2'); await page.waitForTimeout(200);
  await page.keyboard.press('Shift+Tab'); await page.waitForTimeout(150);
  await page.keyboard.press('Control+a'); await page.keyboard.type('999');
  await page.keyboard.press('Tab'); await page.waitForTimeout(150); await page.keyboard.press('Tab'); await page.waitForTimeout(150); await page.keyboard.press('Tab'); await page.waitForTimeout(200);
  console.log('focus on', await ae(), 'strip', await strip());
  await page.keyboard.press('Control+z'); await page.waitForTimeout(300);
  console.log('after Ctrl+Z on button:', await ae(), 'editing?', await strip(), 'row10 amount', await page.evaluate(() => window.__rh3.getRows()[10].amount), JSON.stringify(await logs()));
  // 2) 入力行(セル単位のまま?)
  await page.evaluate(() => window.__rh3.gridRef.current.focusNewRow()); await page.waitForTimeout(300);
  console.log('focusNewRow ->', await ae(), JSON.stringify(await page.evaluate(() => window.__rh3.gridRef.current.getActiveCell())));
  await page.keyboard.type('入力行の摘要'); await page.waitForTimeout(200);
  console.log('typed ->', await ae(), 'strip?', await strip());
  await page.keyboard.press('Tab'); await page.waitForTimeout(200);
  await page.keyboard.type('4321'); await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  const rows = await page.evaluate(() => { const r = window.__rh3.getRows(); return { len: r.length, last: r[r.length - 1] }; });
  console.log('after Enter rows', JSON.stringify(rows), 'strip?', await strip(), JSON.stringify(await logs()));
  console.log('console', consoleMsgs.filter((m) => !/vite|DevTools/.test(m.text)));
  await browser.close();
})();
