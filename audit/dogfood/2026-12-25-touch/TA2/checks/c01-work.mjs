// 指だけで 1 周(明細の表。行ごとの編集の表とセル編集の表の両方)
import { chromium, devices, open, sleep, done, check } from './lib.mjs';
const b = await chromium.launch();
for (const [dev, edit] of [['iPhone 13', 'cell'], ['Pixel 7', 'row']]) {
  console.log(`--- ${dev} edit=${edit}`);
  const t = await open(b, devices[dev], `/?edit=${edit}`);
  await t.toLines();
  const before = await t.lines();
  let c = await t.cell('lines', 'J10001-2', '品番'); await t.tap(c.x, c.y);
  const sel1 = await t.sel('lines'); check('タップで 1 セル選ぶ', sel1?.length === 1 && sel1[0].type === 'cell', sel1);
  const H = async (k) => (await t.handles()).filter((h) => h.c.endsWith(`handle--${k}`)).pop();
  let h = await H('end'); check('つまみが出る', !!h, h);
  await t.shot(`01-${edit}-handles`);
  const to = await t.cell('lines', 'J10001-4', '品名');
  await t.drag(h.x, h.y, to.x, to.y);
  const sel2 = await t.sel('lines'); check('つまみで 3 行 x 2 列', sel2[0].range.start.row === 1 && sel2[0].range.end.row === 3 && sel2[0].range.end.col - sel2[0].range.start.col === 1, sel2);
  await t.long(to.x - 60, to.y); 
  const bar = await t.bar(); check('長押しのバー', bar?.items.length === 5, bar?.items.map((i) => i.t));
  await t.shot(`01-${edit}-bar`);
  await t.press('bar', 'コピー'); await sleep(200);
  const clip = await t.page.evaluate(() => navigator.clipboard.readText()); check('コピーの中身', clip.trim().split('\n').length === 3, clip);
  // 別の所へ貼り付け(下へスクロールして)
  const box = await t.page.evaluate(() => { const r = document.querySelector('#lines .ssg-scroll-container').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  await t.drag(box.x + 200, box.y + box.h - 60, box.x + 200, box.y + 100, { steps: 12 }); await sleep(600);
  const keys = await t.page.evaluate(() => [...document.querySelectorAll('#lines [data-row-key]')].filter((r) => { const q = r.getBoundingClientRect(); const s = document.querySelector('#lines .ssg-scroll-container').getBoundingClientRect(); return q.top > s.top + 130 && q.bottom < s.bottom - 60; }).map((r) => r.dataset.rowKey));
  const dst = keys[1]; console.log('貼り付け先', dst);
  check('スクロールで選択と値は変わらない', JSON.stringify(await t.lines()) === JSON.stringify(before) && JSON.stringify(await t.sel('lines')) === JSON.stringify(sel2));
  c = await t.cell('lines', dst, '品番'); await t.long(c.x, c.y);
  await t.press('bar', '貼り付け'); await sleep(500);
  let now = await t.lines(); const di = now.findIndex((r) => r.id === dst);
  check('貼り付け', [0, 1, 2].every((i) => now[di + i].code === before[1 + i].code && now[di + i].name === before[1 + i].name) && now.filter((r, i) => JSON.stringify(r) !== JSON.stringify(before[i])).length <= 3, now.slice(di, di + 3).map((r) => r.code + r.name));
  // 元に戻す
  c = await t.cell('lines', dst, '品番'); await t.long(c.x, c.y); await t.press('bar', 'ほかの操作'); await sleep(400);
  await t.shot(`01-${edit}-sheet`);
  let sh = await t.sheet(); console.log(sh.items.map((i) => i.t + (i.dis ? '(x)' : '')).join(' | '));
  const undo = sh.items.find((i) => i.t.startsWith('元に戻す'));
  check('元に戻すが見える', undo && !undo.dis, undo);
  if (undo.y > t.page.viewportSize().height - 20) { await t.drag(sh.x + 150, sh.y + sh.h - 40, sh.x + 150, sh.y + 60, { steps: 8 }); await sleep(500); }
  await t.shot(`01-${edit}-sheet-scrolled`);
  await t.press('sheet', '元に戻す'); await sleep(400);
  check('元に戻った', JSON.stringify(await t.lines()) === JSON.stringify(before));
  console.log('sheet still open?', !!(await t.sheet()));
  if (await t.sheet()) await t.press('sheet', '閉じる');
  // 値を打つ(ダブルタップ)
  c = await t.cell('lines', dst, '品名'); await t.dtap(c.x, c.y);
  const ed = await t.page.evaluate(() => { const a = document.activeElement; return `${a.tagName}.${a.className}`; }); check('ダブルタップで編集', ed.startsWith('INPUT'), ed);
  await t.shot(`01-${edit}-edit`);
  check('編集中はつまみが無い', (await t.handles()).filter((x) => /handle--/.test(x.c)).length <= 3, (await t.handles()).filter((x) => /handle--/.test(x.c)).map((x) => [x.c, x.x, x.y]));
  await t.page.keyboard.press('Control+A'); await t.page.keyboard.type('指で打った'); 
  if (edit === 'row') { const s = await t.page.evaluate(() => { const x = [...document.querySelectorAll('.ssg-row-edit-strip button')].find((q) => q.textContent.includes('保存')).getBoundingClientRect(); return [x.x + x.width / 2, x.y + x.height / 2]; }); await t.tap(...s); } else await t.page.keyboard.press('Enter');
  await sleep(400);
  now = await t.lines(); check('打った値', now[di].name === '指で打った', now[di]);
  // 消す
  c = await t.cell('lines', dst, '品名'); await t.long(c.x, c.y); await t.press('bar', '消す'); await sleep(300);
  now = await t.lines(); check('消す', !now[di].name, now[di]);
  check('ほかの行は変わらない', now.every((r, i) => i === di || JSON.stringify(r) === JSON.stringify(before[i])));
  console.log(t.page.logs); await t.ctx.close();
}
await done(b);
