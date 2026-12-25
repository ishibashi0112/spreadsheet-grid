import { launch, open, sleep, diffRows, devices } from './lib.mjs'
const b = await launch()
for (const [n, o] of [['iPhone 13', {}], ['PC', { device: { viewport: { width: 1280, height: 800 } } }], ['iPhone 13 touch=0', { query: '?touch=0' }]]) { const s = await open(b, o); const c = await s.show('E3', 'date'); if (n === 'PC') await s.page.mouse.dblclick(c.x, c.y); else await s.doubleTap(c.x, c.y); await sleep(700); console.log(n, await s.page.evaluate(() => document.activeElement.outerHTML.slice(0, 200)), 'popup', await s.page.evaluate(() => !!document.querySelector('[class*=ssg-dp-],[class*=calendar]'))); await s.context.close() }
// マウス: 右端の列のフィル(2 回目の確かめ。別の表・西倉庫・四角の真ん中より内側)
for (const tab of ['east', 'west']) { const P = tab === 'east' ? 'E' : 'W'; const s = await open(b, { device: { viewport: { width: 700, height: 700 } }, query: '?touch=0', tab }); const m = s.page.mouse; await s.page.evaluate((t) => window.app[t].grid().setScrollPosition({ top: 0, left: 0 }), tab); await sleep(200)
  for (const col of ['shelf', 'stock', 'counted', 'diff', 'checked']) { const c = await s.cell(P + 3, col); console.log('  ', col, c && [Math.round(c.left), Math.round(c.right)]) }
  await s.context.close() }
await b.close()
