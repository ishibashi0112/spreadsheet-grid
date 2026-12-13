const { open } = require('../scripts/lib.cjs');
(async () => {
  const { browser, page, consoleMsgs } = await open('rowEdit=1&n=1000', { reducedMotion: 'reduce' });
  const logs = () => page.evaluate(() => { const l = window.__rh3.log.filter((l) => l.kind !== 'fetched').map((l) => l.kind + ' ' + JSON.stringify(l.detail).slice(0, 140)); window.__rh3.log.length = 0; return l; });
  console.log('state keys', await page.evaluate(() => Object.keys(window.__rh3.gridRef.current.getState())));
  for (const [label, valid] of [['通る', true], ['通らない', false]]) {
    await logs();
    await page.evaluate(() => { const g = window.__rh3.gridRef.current; g.stopRowEdit({ cancel: true }); g.applyState({ filters: { globalText: '', columnFilters: {} } }); g.setActiveCell({ row: 20, col: 5 }); g.focus(); });
    await page.waitForTimeout(250);
    const key = await page.evaluate(() => window.__rh3.gridRef.current.getRowKey(20));
    await page.keyboard.press('F2'); await page.waitForTimeout(200);
    await page.keyboard.press('Control+a'); await page.keyboard.type(valid ? '777' : '0');
    await page.keyboard.press('Tab'); await page.waitForTimeout(250);
    await page.evaluate(() => window.__rh3.gridRef.current.applyState({ filters: { globalText: '存在しない文字列ZZZ', columnFilters: {} } })); await page.waitForTimeout(700);
    const notice = await page.evaluate(() => [...document.querySelectorAll('[role=status],[class*=notice]')].map((e) => e.innerText).filter(Boolean).join(' | '));
    console.log(`[${label}] key=${key}`, JSON.stringify(await logs()));
    console.log('  amount in rows:', await page.evaluate((k) => window.__rh3.getRows().find((r) => r.id === k)?.amount, key), 'notice:', notice.slice(0, 120));
  }
  await browser.close();
})();
