// 本番ビルドで 20,000 行 / 2,312 行の印刷の時間と、その間の長いタスク
const { open } = require('./lib.cjs');
const hook = require('./printhook.cjs');
const lt = () => { window.__long = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push({ s: e.startTime, d: e.duration }); }).observe({ type: 'longtask', buffered: false }); };
(async () => {
  for (let run = 0; run < 2; run++) {
    const { browser, page } = await open({ init: [hook, lt].map((f) => `(${f})();`).join('\n') });
    const g = (f, a) => page.evaluate(f, a);
    // 2,312 行
    await g(() => window.__af1.grid().applyState({ filters: { globalText: '', columnFilters: { status: { kind: 'select', value: '未確定' } }, advancedFilter: { join: 'or', items: [{ columnKey: 'region', filter: { kind: 'set', mode: 'include', values: ['四国'] } }, { columnKey: 'note', filter: { kind: 'text', value: '', mode: 'notBlank' } }] } } }));
    await page.waitForTimeout(500);
    await g(() => { window.__long.length = 0; window.__prints.length = 0; window.__t2 = performance.now(); window.__af1.grid().print(); });
    await page.waitForFunction(() => window.__prints.length > 0, null, { timeout: 90000 });
    const f = await g(() => ({ rows: window.__af1.grid().getRowCounts().shown, ms: Math.round(window.__prints[0].t - window.__t2), longest: Math.round(Math.max(0, ...window.__long.map((l) => l.d))), longSum: Math.round(window.__long.reduce((a, l) => a + l.d, 0)) }));
    await g(() => window.__lastPrintWin && window.__lastPrintWin.dispatchEvent(new Event('afterprint')));
    await page.waitForTimeout(500);
    // 20,000 行
    await g(() => window.__af1.grid().applyState({ filters: { globalText: '', columnFilters: {}, advancedFilter: null } }));
    await page.waitForTimeout(500);
    await g(() => { window.__prints.length = 0; window.__af1.grid().print({ title: '売上明細' }); });
    await page.waitForSelector('dialog.ssg-print-confirm[open]', { timeout: 10000 });
    await g(() => { window.__long.length = 0; window.__t1 = performance.now(); });
    await page.click('dialog.ssg-print-confirm[open] >> text=印刷する');
    await page.waitForFunction(() => window.__prints.length > 0, null, { timeout: 90000 });
    const all = await g(() => ({ ms: Math.round(window.__prints[0].t - window.__t1), kb: Math.round(window.__prints[0].html.length / 1024), longest: Math.round(Math.max(0, ...window.__long.map((l) => l.d))), longSum: Math.round(window.__long.reduce((a, l) => a + l.d, 0)), n: window.__long.length }));
    console.log('run', run + 1, 'filtered', JSON.stringify(f), 'all', JSON.stringify(all));
    await browser.close();
  }
})();
