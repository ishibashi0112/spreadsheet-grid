import { start, done, log, cell, ms } from './h.mjs';
const COLS = `[{ key: 'name', title: '名前', width: 160, editable: true }, { key: 'qty', title: '数量', width: 100, editable: true, filterType: 'number' }]`;
for (const [mode, delay] of [['sync', 0], ['t0', 0], ['t50', 50], ['t500', 500]]) {
  let broken = true; let hits = 0;
  const { page, errs, close } = await start({ lazy: true, before: (p) => p.route(/features\/rowEdit\./, (r) => { hits++; return broken ? r.abort() : r.continue(); }) });
  await page.exposeFunction('fix', () => { broken = false; });
  await page.evaluate(`(([mode, delay]) => { window.count = 0; window.mount('g', { rows: makeRows(20), rowKeyGetter: r => r.id, columns: ${COLS}, validateRow: () => null, onFeatureLoadError: (e) => { window.count++; window.ev = e; window.fix(); if (mode === 'sync') e.retry(); else setTimeout(e.retry, delay); } }, { lazy: true }); })(${JSON.stringify([mode, delay])})`);
  await ms(page, 3500);
  const a = { skeleton: await page.locator('#g [data-skeleton-row]').count(), hits };
  // 後から同じ知らせの retry() を押す
  await page.evaluate(() => window.ev.retry());
  await ms(page, 1500);
  log(mode, a, 'later retry()', { skeleton: await page.locator('#g [data-skeleton-row]').count(), hits, count: await page.evaluate(() => window.count) }, errs);
  await close();
}
await done();