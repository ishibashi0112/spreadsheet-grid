// 端に寄ったつまみ: 下端で切れた行を横へ / 左端で切れた列のフィルを下へ / 終わりのつまみを左端で
import { chromium, devices, open, sleep } from './lib.mjs';
const b = await chromium.launch();
const sc = (t) => t.page.evaluate(() => { const e = document.querySelector('#lines .ssg-scroll-container'); const r = e.getBoundingClientRect(); return { l: e.scrollLeft, t: e.scrollTop, x: r.x, right: r.right, y: r.y, bottom: r.bottom }; });
const slow = async (t, h, dx, dy, hold = 40, n = 40) => { await t.send('touchStart', [[h.x, h.y]]); await sleep(hold); for (let i = 1; i <= n; i++) { await t.send('touchMove', [[h.x + (dx * i) / n, h.y + (dy * i) / n]]); await sleep(20); } };
for (const dev of ['iPhone 13', 'Pixel 7']) {
  { const t = await open(b, devices[dev], '/?edit=cell'); await t.toLines(); // 下端の行を右へ
    const s = await sc(t); const cells = await t.page.evaluate(() => [...document.querySelectorAll('#lines [data-row-key] [role=gridcell]')].filter((e) => e.textContent.startsWith('P-')).map((e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y, r.bottom, e.textContent]; }));
    const last = cells.filter((c) => c[1] < s.bottom - 14).at(-1); await t.tap(last[0], Math.min((last[1] + last[2]) / 2, s.bottom - 6)); const before = await sc(t); const sel0 = (await t.sel('lines'))[0].range; const h = (await t.handles()).find((x) => /--end/.test(x.c));
    await slow(t, h, 60, 0); await t.shot('05e-bottom-' + dev[0]); await t.send('touchEnd', []); await sleep(200); console.log(dev, '下端の行', last[3], '下端', s.bottom, 'つまみ y', h.y, '選択', JSON.stringify(sel0), '→', JSON.stringify((await t.sel('lines'))[0].range), 'scrollTop', before.t, (await sc(t)).t); await t.ctx.close(); }
  { const t = await open(b, devices[dev], '/?edit=cell'); await t.toLines(); // 左で切れた列のフィルを下へ
    await t.page.evaluate(() => { document.querySelector('#lines .ssg-scroll-container').scrollLeft = 160; }); await sleep(300); const c = await t.cell('lines', 'J10001-2', '品名'); const s = await sc(t); console.log('品名の左', c.left, '表の左', s.x);
    await t.tap(c.left + c.w - 20, c.y); const h = (await t.handles()).find((x) => /--fill/.test(x.c)); const a = await t.lines(); const st = await sc(t);
    await slow(t, h, 0, 100, 180); await t.shot('05e-fill-' + dev[0]); await t.send('touchEnd', []); await sleep(400); const z = await t.lines(); const d = []; z.forEach((r, i) => { for (const k of Object.keys(r)) if (r[k] !== a[i][k]) d.push(`${r.id}.${k}`); });
    console.log(dev, 'フィル つまみ x', h.x, '書いた所', d, 'scrollLeft', st.l, (await sc(t)).l); await t.ctx.close(); }
}
await b.close(); process.exit(0);
