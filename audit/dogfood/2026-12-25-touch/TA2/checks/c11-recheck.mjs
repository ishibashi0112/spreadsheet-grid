// 回し直しで NG になった 3 件を、条件を直して確かめる(右端へ引く距離 = 端の向きへ 6px 以上・ダブルタップの後に打つと値の後ろに足される)
import { chromium, devices, open, sleep, done, check } from './lib.mjs';
const b = await chromium.launch();
for (const d of [-6, 2, 8]) {
  const t = await open(b, devices['iPhone 13'], '/?edit=cell'); await t.toLines();
  const box = await t.page.evaluate(() => { const r = document.querySelector('#lines .ssg-scroll-container').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  const c = await t.cell('lines', 'J10001-4', '品名'); await t.tap(c.x, c.y); await sleep(200);
  const e = (await t.handles()).filter((h) => h.c.endsWith('handle--end') && h.y > box.y).pop();
  await t.drag(e.x, e.y, box.x + box.w + d, e.y + 30, { endHold: 1200 });
  const left = await t.page.evaluate(() => document.querySelector('#lines .ssg-scroll-container').scrollLeft); const s = (await t.sel('lines'))[0];
  console.log('右端から', d, '動いた', box.x + box.w + d - e.x, 'left', left, JSON.stringify(s)); if (d === 8) check('端の向きへ引けば右へ流れる', left > 0 && s.range.end.col > 4, [left, s]);
}
for (const [n, act] of [['帯の保存', async (t) => { const s = await t.page.evaluate(() => { const x = [...document.querySelectorAll('#lines button')].find((x) => /^保存/.test(x.textContent.trim())); const r = x.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }); await t.tap(...s); }], ['アプリの保存ボタン', async (t) => { const sv = await t.page.locator('#save').boundingBox(); await t.tap(sv.x + 20, sv.y + 20); }]]) {
  const t = await open(b, devices['Pixel 7'], '/'); await t.toLines(); const c = await t.show('lines', 'J10001-3', '品名'); await t.dtap(c.x, c.y); await t.page.keyboard.type('足す'); await act(t); await sleep(300);
  const name = (await t.lines()).find((r) => r.id === 'J10001-3').name; check(n, name === '部材 C3足す', name);
}
await done(b);
