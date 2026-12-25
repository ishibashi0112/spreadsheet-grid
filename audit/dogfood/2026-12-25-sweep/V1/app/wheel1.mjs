// number のエディタの上でホイールの慣性が続いている間に数字を打つ → 打った数字が落ちないか
import { start, done, log, cell, ms, FW } from './h.mjs';
const ROUNDS = Number(process.argv[2] ?? 12); const N = Number(process.argv[3] ?? 200);
const { page, errs, close } = await start();
await page.evaluate((N) => { const rows = Array.from({ length: N }, (_, i) => ({ id: i + 1, name: 'n' + (i + 1), qty: 0 }));
  window.mount('g', { rows, rowKeyGetter: (r) => r.id, height: 400, columns: [{ key: 'name', title: '名前', width: 160 }, { key: 'qty', title: '数', width: 160, editable: true, editor: { type: 'number' } }, ...Array.from({ length: 8 }, (_, i) => ({ key: 'c' + i, title: 'c' + i, width: 90 }))] }); }, N);
await ms(page, 300);
for (const where of ['上', '外']) {
  let lost = 0; const seen = [];
  for (let k = 0; k < ROUNDS; k++) {
    await page.evaluate(() => window.grids.g.h.scrollToTop?.());
    const r = 2 + (k % 5);
    const b = await cell(page, r, 'qty').boundingBox();
    await page.mouse.dblclick(b.x + 40, b.y + 10); await ms(page, 60);
    await page.keyboard.press('Control+a');
    if (where === '外') await page.mouse.move(b.x + 40, 860);
    let stop = false;
    const wheel = (async () => { while (!stop) { await page.mouse.wheel(0, k % 2 ? 1 : -1); } })();
    for (const c of '1234567890') { await page.keyboard.press(c); }
    stop = true; await wheel; await ms(page, 30);
    const v = await page.evaluate(() => document.querySelector('#g input[type=number]')?.value ?? null);
    seen.push(v); if (v !== '1234567890') lost++;
    await page.keyboard.press('Escape'); await ms(page, 30);
  }
  log(`ポインタは入力欄の${where}`, { lost, of: ROUNDS, seen: seen.filter((v) => v !== '1234567890').slice(0, 6) }, errs);
}
await close(); await done();