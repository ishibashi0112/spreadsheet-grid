// スワイプの邪魔をしないか・値が勝手に書き換わらないか
import { launch, open, sleep, diffRows, Report, devices } from './lib.mjs'
const tab = process.argv[2] ?? 'east'; const P = tab === 'east' ? 'E' : 'W'
const R = new Report('03-swipe ' + tab); const b = await launch()
const s = await open(b, { tab })
// 前もって値を入れておく(フィルで消えたら分かるように)
await s.page.evaluate((t) => window.app[t].setRows((r) => r.map((x, i) => ({ ...x, counted: i * 3 }))), tab); await sleep(200)
const base = await s.rows()
const same = async (label) => { const d = diffRows(base, await s.rows()); R.check(label + ': 値は同じ', d.length === 0, d.slice(0, 6).join(' ')) }
// 縦のスワイプ
let sc = await s.scroll()
await s.drag({ x: 200, y: 450 }, { x: 205, y: 250 }, { steps: 8 }); await sleep(500)
R.check('縦のスワイプで進む', (await s.scroll()).top > sc.top + 100, JSON.stringify([sc, await s.scroll()]))
R.check('スワイプで選択されない', (await s.selection()) === 'null', await s.selection())
sc = await s.scroll()
await s.drag({ x: 330, y: 400 }, { x: 160, y: 402 }, { steps: 8 }); await sleep(500)
R.check('横のスワイプで進む', (await s.scroll()).left > sc.left + 80, JSON.stringify([sc, await s.scroll()]))
await s.page.evaluate((t) => { window.app[t].grid().setScrollPosition({ top: 0, left: 0 }) }, tab); await sleep(300)
// 範囲を選んだまま・つまみの近くからスワイプ
let c = await s.show(P + 5, 'counted'); await s.tap(c.x, c.y); await sleep(500)
let hs = (await s.handles()).filter((x) => /handle--/.test(x.cls) && !/mark/.test(x.cls))
const fill = hs.find((x) => x.cls.includes('--fill')), start = hs.find((x) => x.cls.includes('--start')), end = hs.find((x) => x.cls.includes('--end'))
const reset = async () => { await s.page.evaluate((t) => { window.app[t].grid().setScrollPosition({ top: 0, left: window.__left }) }, tab); await sleep(250); c = await s.cell(P + 5, 'counted'); await s.tap(c.x, c.y); await sleep(350) }
await s.page.evaluate((t) => { window.__left = window.app[t].grid().getScrollPosition().left }, tab)
for (const [name, h] of [['フィル', fill], ['左上', start], ['右下', end]]) {
  for (const [dir, dx, dy] of [['上へ', 0, -150], ['下へ', 0, 150], ['左へ', -120, 0]]) {
    for (const [ox, oy] of [[0, 0], [10, 10], [24, 24]]) {
      await reset(); sc = await s.scroll()
      await s.drag({ x: h.x + ox, y: h.y + oy }, { x: h.x + ox + dx, y: h.y + oy + dy }, { steps: 7, stepMs: 12, holdEnd: 0 }); await sleep(300)
      const e = await s.scroll(); const sel = await s.selection()
      const d = diffRows(base, await s.rows())
      console.log(`   ${name}+${ox} ${dir} さっと: scroll ${sc.top}/${sc.left} → ${Math.round(e.top)}/${Math.round(e.left)} sel ${sel}`)
      if (d.length) R.check(`${name}+${ox} ${dir} さっと: 値は同じ`, false, d.slice(0, 5).join(' '))
    }
  }
}
await same('つまみの近くからのスワイプ')
// 2 本指
await reset()
await s.send('touchStart', [{ x: 200, y: 300, id: 0 }]); await sleep(30)
await s.send('touchStart', [{ x: 200, y: 300, id: 0 }, { x: 250, y: 380, id: 1 }])
for (let i = 1; i <= 10; i++) { await s.send('touchMove', [{ x: 200 - i * 6, y: 300 - i * 8, id: 0 }, { x: 250 + i * 6, y: 380 + i * 8, id: 1 }]); await sleep(16) }
await sleep(600); await s.send('touchEnd', []); await sleep(400)
R.check('2 本指でバーが出ない', (await s.bar()) === null); await same('2 本指')
R.check('例外・警告なし', s.errors.length === 0, s.errors.join(' | ').slice(0, 500))
R.end(); await b.close()
