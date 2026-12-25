// 現実の速さ: ホイール(トラックパッドの慣性)約 60 回/秒 + 打鍵 約 90ms ごと
import { start, done, log, cell, ms, FW } from './h.mjs';
const ROUNDS = Number(process.argv[2] ?? 12); const WG = Number(process.argv[3] ?? 16); const KG = Number(process.argv[4] ?? 90);
const { page, errs, close } = await start();
await page.evaluate(() => { const rows = Array.from({ length: 200 }, (_, i) => ({ id: i + 1, name: 'n' + (i + 1), qty: 0 }));
  window.mount('g', { rows, rowKeyGetter: (r) => r.id, height: 400, columns: [{ key: 'name', title: '名前', width: 160 }, { key: 'qty', title: '数', width: 160, editable: true, editor: { type: 'number' } }] }); });
await ms(page, 300);
let lost = 0, wheels = 0; const seen = [];
for (let k = 0; k < ROUNDS; k++) {
  await page.evaluate(() => window.grids.g.h.scrollToTop?.());
  const b = await cell(page, 2 + (k % 5), 'qty').boundingBox();
  await page.mouse.dblclick(b.x + 40, b.y + 10); await ms(page, 80);
  await page.keyboard.press('Control+a');
  let stop = false; const ps = [];
  const wheel = (async () => { while (!stop) { ps.push(page.mouse.wheel(0, k % 2 ? 1 : -1)); wheels++; await new Promise((r) => setTimeout(r, WG)); } })();
  for (const c of '123456') { ps.push(page.keyboard.press(c)); await new Promise((r) => setTimeout(r, KG)); }
  stop = true; await wheel; await Promise.all(ps); await ms(page, 60);
  const v = await page.evaluate(() => document.querySelector('#g input[type=number]')?.value ?? null);
  if (v !== '123456') { lost++; seen.push(v); }
  await page.keyboard.press('Escape'); await ms(page, 30);
}
log(`ホイール ${WG}ms・打鍵 ${KG}ms`, { lost, of: ROUNDS, wheels, seen: seen.slice(0, 8) }, errs, `load ${(await import('node:fs')).readFileSync('/proc/loadavg', 'utf8').slice(0, 5)}`);
await close(); await done();