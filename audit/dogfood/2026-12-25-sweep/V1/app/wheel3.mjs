import { start, done, log, cell, ms, FW } from './h.mjs';
const { page, close } = await start();
await page.evaluate(() => { const rows = Array.from({ length: 200 }, (_, i) => ({ id: i + 1, name: 'n' + (i + 1), qty: 0 }));
  window.mount('g', { rows, rowKeyGetter: (r) => r.id, height: 400, columns: [{ key: 'name', title: '名前', width: 160 }, { key: 'qty', title: '数', width: 160, editable: true, editor: { type: 'number' } }] });
  const d = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'readOnly'); window.win = []; let t = 0;
  Object.defineProperty(HTMLInputElement.prototype, 'readOnly', { configurable: true, get: d.get, set(v) { if (v) t = performance.now(); else if (t) { window.win.push(performance.now() - t); t = 0; } d.set.call(this, v); } }); });
await ms(page, 300);
const b = await cell(page, 3, 'qty').boundingBox(); await page.mouse.dblclick(b.x + 40, b.y + 10); await ms(page, 80);
for (let i = 0; i < 120; i++) { page.mouse.wheel(0, i % 4 < 2 ? 1 : -1); await new Promise((r) => setTimeout(r, 16)); }
await ms(page, 200);
const w = (await page.evaluate(() => window.win)).sort((a, b) => a - b); const q = (p) => +(w[Math.floor((w.length - 1) * p)] ?? 0).toFixed(1);
log('readOnly の長さ ms', { n: w.length, min: q(0), p10: q(0.1), p25: q(0.25), p50: q(0.5), p90: q(0.9) });
await close(); await done();