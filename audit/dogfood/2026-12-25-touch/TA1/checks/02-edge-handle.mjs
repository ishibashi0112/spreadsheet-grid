// 右端の列で、つまみを真下(横 0px)に引く。横に流れて列が増えるか
import { launch, open, sleep, Report, devices } from './lib.mjs'
const R = new Report('02-edge-handle'); const b = await launch()
for (const [dev, dx] of [['iPhone 13', 0], ['Pixel 7', 0], ['iPhone 13', -29]]) {
  const s = await open(b, { device: devices[dev] })
  let c = await s.show('E3', 'counted')
  await s.tap(c.x, c.y); await sleep(500)
  const h = (await s.handles()).find((x) => x.cls.includes('handle--end') && !x.cls.includes('mark'))
  const t = await s.cell('E8', 'counted'); const sc0 = await s.scroll()
  await s.drag({ x: h.x, y: h.y }, { x: h.x + dx, y: t.y }, { steps: 20, stepMs: 25, holdEnd: 500, release: false })
  if (dev === 'iPhone 13' && dx === 0) await s.shot('02-edge-dragging')
  await s.send('touchEnd', []); await sleep(250)
  const sel = JSON.parse(await s.selection()); const sc1 = await s.scroll()
  R.check(`${dev} dx=${dx}: 真下に引いたら 1 列のまま`, sel.start.col === sel.end.col, JSON.stringify({ handleX: h.x, width: s.page.viewportSize().width, sel, sc0, sc1 }))
  await s.context.close()
}
R.end(); await b.close()
