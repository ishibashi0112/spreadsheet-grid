// スワイプの邪魔をしない / 値が勝手に変わらない / 親のスクロール / 端の自動スクロール / フィル / 行のドラッグ / 行の選択
import { chromium, devices, open, sleep, done, check } from './lib.mjs';
const b = await chromium.launch();
const t = await open(b, devices['iPhone 13'], '/?edit=cell');
await t.toLines();
const same = async (n) => check(n, JSON.stringify(await t.lines()) === JSON.stringify(before));
const before = await t.lines();
const sc = () => t.page.evaluate(() => { const s = document.querySelector('#lines .ssg-scroll-container'), p = document.querySelector('#scroller'); return { top: Math.round(s.scrollTop), left: Math.round(s.scrollLeft), page: Math.round(p.scrollTop), orders: Math.round(document.querySelector('#orders .ssg-scroll-container').scrollTop) }; });
const box = await t.page.evaluate(() => { const r = document.querySelector('#lines .ssg-scroll-container').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
const H = async (k) => (await t.handles()).filter((h) => h.c.endsWith(`handle--${k}`) && h.y > box.y).pop();
let c = await t.cell('lines', 'J10001-4', '品番'); await t.tap(c.x, c.y);
const selText = async () => JSON.stringify(await t.sel('lines'));
const s0 = await selText();
let p0 = await sc();
await t.drag(c.x, c.y + 80, c.x, c.y - 60); await sleep(500); let p1 = await sc(); check('選んだまま縦スワイプ', p1.top > p0.top && (await selText()) === s0, [p0, p1]);
await t.drag(300, box.y + 250, 120, box.y + 250); await sleep(500); let p2 = await sc(); check('選んだまま横スワイプ', p2.left > p1.left && (await selText()) === s0, p2);
await t.page.evaluate(() => { const s = document.querySelector('#lines .ssg-scroll-container'); s.scrollTo(0, 0); }); await sleep(300);
// つまみの近くから(セルの中央・つまみの 25px 右下・フィルのすぐ下)のスワイプ
c = await t.cell('lines', 'J10001-4', '品番'); let e = await H('end'), f = await H('fill');
console.log('cell', c, 'end', e, 'fill', f);
for (const [n, x, y] of [['セルの中央', c.x, c.y], ['終わりのつまみの右下 26px', e.x + 26, e.y + 26], ['フィルのつまみの上', f.x, f.y], ['フィルのつまみのすぐ下 20px', f.x, f.y + 20]]) {
  await t.page.evaluate(() => document.querySelector('#lines .ssg-scroll-container').scrollTo(0, 0)); await sleep(250);
  p0 = await sc(); await t.drag(x, y, x + 5, y - 120, { steps: 8, step: 12 }); await sleep(500); p1 = await sc();
  check(`すぐ払う: ${n}`, p1.top > p0.top && (await selText()) === s0, [p1, await selText()]); await same(`  値は変わらない: ${n}`);
}
// 端の自動スクロール
await t.page.evaluate(() => document.querySelector('#lines .ssg-scroll-container').scrollTo(0, 0)); await sleep(300);
e = await H('end'); await t.drag(e.x, e.y, e.x + 20, box.y + box.h - 8, { endHold: 1500 });
let s = (await t.sel('lines'))[0]; p1 = await sc(); check('端の自動スクロール(下)', p1.top > 0 && s.range.end.row > 8, [p1, s]);
e = await H('end'); console.log('end handle after', e);
// 右端
if (e) { await t.drag(e.x, e.y, box.x + box.w - 6, box.y + 200, { endHold: 1200 }); s = (await t.sel('lines'))[0]; p1 = await sc(); check('端の自動スクロール(右)', p1.left > 0 && s.range.end.col > 4, [p1, s]); await t.shot('03-right'); }
await same('範囲を広げただけでは値は変わらない');
// 端のつまみを始まりより前へ引く(反転)
await t.page.evaluate(() => document.querySelector('#lines .ssg-scroll-container').scrollTo(0, 0)); await sleep(200);
c = await t.cell('lines', 'J10001-4', '品名'); await t.tap(c.x, c.y); e = await H('end'); const up = await t.cell('lines', 'J10001-2', '品番'); await t.drag(e.x, e.y, up.x, up.y);
s = (await t.sel('lines'))[0]; check('終わりのつまみを始まりの左上へ', JSON.stringify(s), s); await t.shot('03-flip'); console.log((await t.handles()).filter((h) => /handle--/.test(h.c)).map((h) => [h.c.split('--')[1], h.x, h.y]));
// フィル(押さえてから引く)
c = await t.cell('lines', 'J10001-3', '品名'); await t.tap(c.x, c.y); f = await H('fill'); const dn = await t.cell('lines', 'J10001-6', '品名');
await t.drag(f.x - 4, f.y + 4, f.x - 4, dn.y, { hold: 200 }); await sleep(400);
let now = await t.lines(); check('フィルで下へ 3 行', now.slice(3, 6).every((r, i) => r.name !== before[3 + i].name) || now.slice(3, 6).map((r) => r.name).join() , now.slice(2, 7).map((r) => r.name)); await t.shot('03-fill');
console.log('changed ids', now.filter((r, i) => JSON.stringify(r) !== JSON.stringify(before[i])).map((r) => r.id));
// 親のスクロール: 表の外側から
p0 = await sc(); await t.drag(200, box.y + box.h + 110, 200, box.y + box.h - 200); await sleep(400); console.log('page scroll', p0, await sc());
await done(b);
