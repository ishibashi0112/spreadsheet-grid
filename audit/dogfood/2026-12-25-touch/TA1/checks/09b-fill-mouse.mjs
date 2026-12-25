import { launch, open, sleep, diffRows } from './lib.mjs'
const b = await launch()
for (const q of ['?touch=0', '']) for (const col of ['counted']) {
  const s = await open(b, { device: { viewport: { width: 390, height: 664 } }, query: q }); const m = s.page.mouse; let c = await s.show('E3', col); await m.click(c.x, c.y); await s.page.keyboard.type('1'); await s.page.keyboard.press('Enter'); await sleep(200); await m.click(c.x, c.y); await sleep(300)
  const base = await s.rows(); const f = await s.rect('.ssg-fill-handle'); const t = await s.cell('E6', col)
  const at = await s.page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.className, [386, f.y])
  await m.move(386, f.y); await m.down(); await m.move(386, t.y, { steps: 10 }); await sleep(300); await m.up(); await sleep(400)
  const o = await s.rect('.ssg-fill-options'); console.log(q || 'touch=1', '四角', f.left, f.right, '押した所', at, '埋めた', diffRows(base, await s.rows()).join(' '), 'ボタン', JSON.stringify(o && [Math.round(o.left), Math.round(o.right), o.top]), JSON.stringify(await s.scroll()))
  await s.shot('09b' + (q ? '-t0' : '-t1')); await s.context.close()
}
// 右端の列を真下にドラッグ(マウス)
{ const s = await open(b, { device: { viewport: { width: 390, height: 664 } }, query: '?touch=0' }); const m = s.page.mouse; const c = await s.show('E3', 'counted'); const t = await s.cell('E7', 'counted')
  for (const x of [c.x, 380]) { await s.show('E3', 'counted'); await m.move(x, c.y); await m.down(); await m.move(x, t.y, { steps: 10 }); await sleep(400); await m.up(); console.log('マウスで真下へ x=', x, await s.selection(), JSON.stringify(await s.scroll())) } }
await b.close()
