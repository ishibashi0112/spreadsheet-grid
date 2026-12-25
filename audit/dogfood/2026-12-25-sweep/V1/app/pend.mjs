import { start, done, log, ms, FW } from './h.mjs';
const { page, errs, close } = await start();
await page.evaluate(`window.mount('g', { rows: makeRows(5), rowKeyGetter: r => r.id, createRow: () => ({ id: 100 + (window.nid = (window.nid ?? 0) + 1), name: 'new' }), columns: [{ key: 'name', title: '名前', width: 160, editable: true }, { key: 'qty', title: '数', width: 100, editable: true }] }); 0`);
await ms(page, 300);
for (const [kind, busy] of [['applyRows', 0], ['applyRows', 1100], ['setCellValues', 0], ['setCellValues', 1100], ['insertRows', 0], ['insertRows', 1100]]) {
  const r = await page.evaluate(async ([kind, busy]) => {
    const g = window.grids.g; const h = g.h;
    const spin = (n) => { const t = performance.now(); while (performance.now() - t < n); };
    const tag = kind + busy;
    if (kind === 'applyRows') { h.applyRows((p) => p.map((r) => r.id === 1 ? { ...r, name: 'A' + tag } : r)); spin(busy); h.applyRows((p) => p.map((r) => r.id === 2 ? { ...r, name: 'B' + tag } : r)); }
    if (kind === 'setCellValues') { h.setCellValues([{ rowKey: 1, columnKey: 'name', value: 'A' + tag }]); spin(busy); h.setCellValues([{ rowKey: 2, columnKey: 'name', value: 'B' + tag }]); }
    if (kind === 'insertRows') { const a = h.insertRows({ values: [{ name: 'A' + tag }] }); spin(busy); const b = h.insertRows({ values: [{ name: 'B' + tag }] }); window.ins = [a, b]; }
    await new Promise((r) => setTimeout(r, 300));
    return { rows: g.rowsNow.map((r) => r.name), ins: window.ins };
  }, [kind, busy]);
  log(kind, busy, r);
}
log(errs); await close(); await done();