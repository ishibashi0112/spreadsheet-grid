import { launch, open, sleep, diffRows, Report } from './lib.mjs'
const b = await launch()
for (const tab of ['east', 'west']) { const s = await open(b, { viewport: { width: 320, height: 568 }, tab }); const P = tab === 'east' ? 'E' : 'W'
  for (const col of ['stock', 'counted', 'shelf', 'memo']) { const c = await s.show(P + 3, col); await s.longPress(c.x, c.y); const bar = await s.bar(); console.log(tab, col, 'cell', Math.round(c.left), Math.round(c.right), 'bar', bar && [Math.round(bar.left), Math.round(bar.right)], bar?.items.map((x) => `${x.t}@${Math.round(x.x)} ${Math.round(x.w)}x${Math.round(x.h)}`).join(' | ')); if (col === 'counted') await s.shot('13-320-bar-' + tab); if (bar) { await s.pressBar('ほかの操作'); await sleep(300); if (col === 'counted') await s.shot('13-320-sheet-' + tab); console.log('  sheet', !!(await s.sheet())) } await s.tap(40, 18); await sleep(250) }
  await s.context.close() }
await b.close()
