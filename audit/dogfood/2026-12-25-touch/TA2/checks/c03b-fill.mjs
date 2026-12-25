// フィルのつまみ: 指がどの行の上にあるときどこまで埋まるか
import { chromium, devices, open, sleep, done, check } from './lib.mjs';
const b = await chromium.launch();
const t = await open(b, devices['iPhone 13'], '/?edit=cell');
await t.toLines();
const box = await t.page.evaluate(() => { const r = document.querySelector('#lines .ssg-scroll-container').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
const H = async (k) => (await t.handles()).filter((h) => h.c.endsWith(`handle--${k}`) && h.y > box.y).pop();
for (const [gx, gy, target, frac, hold] of [[-4, 4, 6, 0.5, 0], [-4, 4, 6, 0.5, 400], [0, 0, 6, 0.5, 400], [0, 12, 6, 0.5, 400], [0, 0, 6, 0.9, 400], [0, 0, 6, 0.1, 400]]) {
  const before = await t.lines();
  const c = await t.cell('lines', 'J10001-3', '品名'); await t.tap(c.x, c.y); const f = await H('fill'); const dn = await t.cell('lines', `J10001-${target}`, '品名');
  const y1 = dn.top + dn.h * frac;
  await t.drag(f.x + gx, f.y + gy, f.x + gx, y1, { hold: 220, endHold: hold, end: false });
  await t.shot(`03b-fill-${gy}-${frac}-${hold}`);
  await t.send('touchEnd', []); await sleep(500);
  const now = await t.lines(); console.log(`掴み(${gx},${gy}) 行${target}の${frac} hold${hold}: fill中心y=${f.y} 指y=${y1} 埋まった行`, now.filter((r, i) => r.name !== before[i].name).map((r) => r.id + '=' + r.name));
  await t.page.evaluate(() => window.__app.lines.current.undo()); await sleep(300);
}
await done(b);
