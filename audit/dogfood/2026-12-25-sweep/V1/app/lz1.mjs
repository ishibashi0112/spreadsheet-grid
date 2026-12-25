import { start, done, log, cell, ms } from './h.mjs';
const COLS = `[{ key: 'name', title: '名前', width: 160, editable: true }, { key: 'qty', title: '数量', width: 100, editable: true, filterType: 'number' }]`;
// 1. 同期の retry(confirm)
for (const mode of ['sync', 'microtask', 'timeout']) {
  let broken = true; let hits = 0;
  const { page, errs, close } = await start({ lazy: true, before: (p) => p.route(/features\/rowEdit\./, (r) => { hits++; return broken ? r.abort() : r.continue(); }) });
  page.on('dialog', (d) => { broken = false; return d.accept(); });
  await page.evaluate(`(mode => { const n = window; n.count = 0; window.mount('g', { rows: makeRows(20), rowKeyGetter: r => r.id, columns: ${COLS}, validateRow: () => null, onFeatureLoadError: (e) => { n.count++; if (mode === 'sync') { if (window.confirm('読み直しますか')) e.retry(); } else { window.confirm('x'); mode === 'microtask' ? queueMicrotask(e.retry) : setTimeout(e.retry, 0); } } }, { lazy: true }); })(${JSON.stringify(mode)})`);
  await ms(page, 5000);
  log('retry', mode, { count: await page.evaluate(() => window.count), cells: await page.locator('#g .ssg-body-cell').count(), skeleton: await page.locator('#g [data-skeleton-row]').count(), inert: await page.locator('#g [inert]').count(), hits, errs });
  await close();
}
// 1b. 表ができた後の機能(日付のエディタ)で同期 retry
{
  let broken = true; let hits = 0;
  const { page, errs, close } = await start({ lazy: true, before: (p) => p.route(/features\/dateTimeEditors\./, (r) => { hits++; return broken ? r.abort() : r.continue(); }) });
  await page.evaluate(`window.count = 0; window.mount('g', { rows: makeRows(20), rowKeyGetter: r => r.id, columns: [...${COLS}, { key: 'd', title: '日', width: 120, editable: true, editor: { type: 'date' } }], onFeatureLoadError: (e) => { window.count++; e.retry(); } }, { lazy: true }); 0`);
  await ms(page, 2500);
  broken = false;
  await ms(page, 2500);
  await cell(page, 1, 'name').dblclick();
  await ms(page, 200);
  log('retry dateTime sync', { count: await page.evaluate(() => window.count), editor: await page.locator('#g .ssg-cell-editor-input').count(), readonlyMark: await page.evaluate(() => document.querySelector('#g .ssg-root')?.className), hits, errs });
  await close();
}
await done();