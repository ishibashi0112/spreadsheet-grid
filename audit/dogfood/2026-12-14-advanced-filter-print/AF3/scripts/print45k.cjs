// 上限近く(約 4.6 万行)の印刷の時間(本番)
const { open } = require('./lib.cjs');
(async () => {
  const { browser, page } = await open('fail=0');
  await page.evaluate(() => window.__af3.grid.applyState({ filters: { advancedFilter: { join: 'and', items: [{ columnKey: 'date', filter: { kind: 'dateSet', condition: { mode: 'range', from: '2026-03-01', to: '2026-04-03' }, set: null } }] } } }));
  await page.waitForTimeout(1500);
  console.log('rows', await page.evaluate(() => window.__af3.grid.getRowCounts().shown));
  for (let i = 0; i < 2; i++) {
    await page.evaluate(() => { window.__lt = []; window.__ltObs?.disconnect(); window.__ltObs = new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push(Math.round(e.duration)); }); window.__ltObs.observe({ type: 'longtask' }); window.__pp = window.__af3.grid.print({ title: '取引明細' }); });
    await page.waitForSelector('.ssg-print-confirm-continue');
    const t0 = Date.now();
    await page.locator('.ssg-print-confirm-continue').click({ timeout: 120000 });
    const res = await page.evaluate(async () => await window.__pp);
    const wall = Date.now() - t0;
    await page.waitForTimeout(1000);
    const m = await page.evaluate(() => ({ lt: window.__lt, heap: Math.round(performance.memory.usedJSHeapSize / 1048576), iframes: document.querySelectorAll('iframe').length }));
    console.log('print', JSON.stringify(res), 'wall', wall, JSON.stringify(m));
  }
  await browser.close();
})();
