const { open } = require('../scripts/lib.cjs');
(async () => {
  const { browser, page, consoleMsgs } = await open('rowEdit=1&n=1000', { reducedMotion: 'reduce' });
  const logs = () => page.evaluate(() => { const l = window.__rh3.log.filter((l) => l.kind !== 'fetched').map((l) => l.kind + ' ' + JSON.stringify(l.detail).slice(0, 160)); window.__rh3.log.length = 0; return l; });
  for (const [label, valid] of [['検査が通る直し', true], ['検査が通らない直し', false]]) {
    await logs();
    await page.evaluate(() => { const g = window.__rh3.gridRef.current; g.setActiveCell({ row: 20, col: 5 }); g.focus(); });
    await page.waitForTimeout(150);
    const key = await page.evaluate(() => window.__rh3.gridRef.current.getRowKey(20));
    await page.keyboard.press('F2'); await page.waitForTimeout(200);
    await page.keyboard.press('Control+a'); await page.keyboard.type(valid ? '777' : '0');
    await page.keyboard.press('Tab'); await page.waitForTimeout(250);
    await page.evaluate((k) => window.__rh3.externalRemove(k), key); await page.waitForTimeout(500);
    const strip = await page.evaluate(() => !!document.querySelector('.ssg-row-edit-strip'));
    console.log(`[${label}] key=${key} strip=${strip}`);
    console.log('  logs', JSON.stringify(await logs(), null, 0));
    const still = await page.evaluate((k) => window.__rh3.getRows().find((r) => r.id === k), key);
    console.log('  row in rows after:', JSON.stringify(still)?.slice(0, 120));
  }
  console.log('console', consoleMsgs.filter((m) => !/vite|DevTools/.test(m.text)).map((m) => m.text.slice(0, 200)));
  await browser.close();
})();
