import { launch, open, sleep, diffRows } from './lib.mjs'
const b = await launch()
for (const [tab, w, q] of [['east', 556, '?touch=0'], ['west', 556, '?touch=0'], ['east', 556, '']]) { const P = tab === 'east' ? 'E' : 'W'; const s = await open(b, { device: { viewport: { width: w, height: 700 } }, query: q, tab }); const m = s.page.mouse
  await s.page.evaluate(([t, k]) => window.app[t].grid().setCellValues([{ rowKey: k + 3, columnKey: 'counted', value: 5 }]), [tab, P]); await sleep(200); let c = await s.show(P + 3, 'counted'); const base = await s.rows(); await m.click(c.x, c.y); await sleep(300); const f = await s.rect('.ssg-fill-handle'); const t = await s.cell(P + 6, 'counted'); const a = (await s.scroll()).left; const x = Math.min(f.x, w - 3)
  await m.move(x, f.y); await m.down(); await m.move(x, t.y, { steps: 12 }); await sleep(300); await m.up(); await sleep(300); console.log(tab, q || 'touch=1(マウス)', '四角 x', f.x, '/', w, '横', a, '→', (await s.scroll()).left, '書いたもの', diffRows(base, await s.rows()).join(' ')); await s.context.close() }
await b.close()
