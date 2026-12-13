const { open } = require('./lib.cjs');
const Q = process.env.Q || 'rowEdit=1&n=1000';
(async () => {
  const { browser, page } = await open(Q, { reducedMotion: 'reduce' });
  await page.evaluate(() => {
    window.__focusLog = [];
    document.addEventListener('focusin', (e) => { const a = e.target; window.__focusLog.push(Math.round(performance.now()) + ' ' + (a.getAttribute('aria-label') || a.getAttribute('data-ssg-row-edit-button') || a.className.slice(0, 20))); }, true);
    document.addEventListener('keydown', (e) => { if (e.key === 'Tab') window.__focusLog.push(Math.round(performance.now()) + ' keydown Tab on ' + (e.target.getAttribute('aria-label') || e.target.className.slice(0, 20)) + (e.defaultPrevented ? ' (prevented)' : '')); }, true);
  });
  const ae = () => page.evaluate(() => { const a = document.activeElement; return `${a.tagName} ${a.getAttribute('data-ssg-row-edit-button') || ''} ${a.getAttribute('aria-label') || a.className.slice(0, 20)}`; });
  for (const [label, waitAfterF2, waitBetween] of [['no wait', 0, 0], ['wait 300 after F2', 300, 0], ['wait 30 between', 300, 30], ['wait 80 between', 300, 80]]) {
    await page.evaluate(() => { window.__focusLog = []; const g = window.__rh3.gridRef.current; g.setActiveCell({ row: 40, col: 1 }); g.focus(); });
    await page.waitForTimeout(200);
    await page.keyboard.press('F2');
    if (waitAfterF2) await page.waitForTimeout(waitAfterF2);
    await page.evaluate(() => { window.__focusLog = []; });
    for (let i = 0; i < 7; i++) { await page.keyboard.press('Tab'); if (waitBetween) await page.waitForTimeout(waitBetween); }
    await page.waitForTimeout(400);
    console.log(`[${label}] -> ${await ae()}`);
    console.log('   ' + (await page.evaluate(() => window.__focusLog)).join('\n   '));
    await page.keyboard.press('Escape'); await page.waitForTimeout(250);
  }
  await browser.close();
})();
