// 下端の近くの行のフィルのつまみを右へ引く(指)/ 右端の近くの列の小さな四角を下へ(マウス)
import { chromium, devices, open, sleep } from './lib.mjs';
const b = await chromium.launch();
const diff = (a, z) => { const d = {}; z.forEach((r, i) => { for (const k of Object.keys(r)) if (r[k] !== a[i][k]) (d[k] ??= []).push(r.id.split('-')[1]); }); return d; };
for (const dev of ['iPhone 13', 'Pixel 7']) for (const at of ['下端', '中ほど']) for (const secs of [0.8]) {
  const t = await open(b, devices[dev], '/?edit=cell'); await t.toLines();
  const bottom = await t.page.evaluate(() => document.querySelector('#lines .ssg-scroll-container').getBoundingClientRect().bottom);
  const cells = await t.page.evaluate(() => [...document.querySelectorAll('#lines [data-row-key] [role=gridcell]')].filter((e) => e.textContent.startsWith('P-')).map((e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y, r.bottom, e.textContent]; })).then((cs) => cs.filter((c) => c[1] < bottom - 14));
  const c = at === '下端' ? cells.at(-1) : cells[2]; await t.tap(c[0], Math.min((c[1] + c[2]) / 2, bottom - 6)); const h = (await t.handles()).find((x) => /--fill/.test(x.c)); const a = await t.lines();
  await t.send('touchStart', [[h.x, h.y]]); await sleep(180); const n = secs * 50; for (let i = 1; i <= n; i++) { await t.send('touchMove', [[h.x + (130 * i) / n, h.y]]); await sleep(20); } await t.shot(`05f-${dev[0]}-${at}`); await t.send('touchEnd', []); await sleep(400);
  console.log(dev, at, c[3], 'つまみ y', h.y, '下端', bottom, '書いた所', JSON.stringify(diff(a, await t.lines()))); await t.ctx.close();
}
await b.close(); process.exit(0);
