// スクロールの邪魔をしない・値が勝手に変わらない / 2 本指・連打・長押し中に動かす・別の指
import { launch, open, shot, cellAt, marks, bar, sheet, btn, tapBtn, done, sel, sleep, rows, diff, scroll, check } from './lib.mjs'
const b = await launch()
const tab = process.env.TAB ?? 'shift'; const rtl = false
const { page, f } = await open(`tab=${tab}&${process.env.Q ?? ''}`, { viewport: { width: 390, height: 844 } })
const r0 = await rows(page); const same = async (n) => { const d = diff(r0, await rows(page)); check(n + ': 値が変わらない', d.length === 0, d.slice(0, 8)) }
const S = rtl ? -240 : 240
const reset = async (y = 0) => { await page.evaluate(([x, y]) => document.querySelector('.ssg-scroll-container').scrollTo(x, y), [S, y]); await sleep(300) }
if ((process.env.Q ?? '').includes('rtl')) await page.evaluate(() => { document.documentElement.dir = 'rtl' }); await reset()
let c = await cellAt(page, 6, 'd3'); await f.tap(c); let m = await marks(page); const t = await cellAt(page, 8, 'd4'); await f.drag(m.end, t); const s0 = await sel(page); check('範囲', s0 === '5,5-7,6', s0)
// 範囲の中から縦・横にスワイプ
await f.drag(t, { x: t.x, y: t.y - 200 }, { steps: 6, dt: 8 }); await sleep(600); let sc = await scroll(page); check('範囲の中から縦スワイプで動く', sc.y > 80, sc); check('選択は残る', (await sel(page)) === s0); await reset()
await f.drag({ x: t.x, y: t.y }, { x: t.x - (rtl ? -120 : 120), y: t.y }, { steps: 6, dt: 8 }); await sleep(600); sc = await scroll(page); check('範囲の中から横スワイプで動く', Math.abs(sc.x - S) > 40, sc); check('選択は残る(横)', (await sel(page)) === s0); await reset(); await same('スワイプ')
// つまみの近くから払う(各つまみ × 4 方向)
for (const name of ['start', 'end', 'fill']) for (const [dx, dy] of [[0, -90], [0, 90], [-70, 0], [70, 0]]) {
  await reset(60); await page.evaluate(() => {}); m = await marks(page); const p = m[name]; if (!p) { console.log('  つまみ無し', name); continue }
  await f.drag(p, { x: p.x + dx, y: p.y + dy }, { steps: 5, dt: 8 }); await sleep(250)
  const now = await sel(page); const d = diff(r0, await rows(page))
  if (d.length) check(`${name} から払う(${dx},${dy}): 値が変わらない`, false, d.slice(0, 6))
  if (now !== s0) { await reset(0); c = await cellAt(page, 6, 'd3'); await f.tap(c); m = await marks(page); await f.drag(m.end, await cellAt(page, 8, 'd4')) }
  if ((await sel(page)) !== s0) console.log('  範囲を作り直せない', await sel(page))
}
await same('つまみから払う')
// つまみの中心から 14〜20px 外れた所
await reset(60)
for (const [ox, oy] of [[-16, 0], [16, 0], [0, 16], [0, -16], [-22, 6]]) { m = await marks(page); if (!m.fill) break; const p = { x: m.fill.x + ox, y: m.fill.y + oy }; await f.drag(p, { x: p.x, y: p.y - 80 }, { steps: 5, dt: 8 }); await sleep(200); await reset(60) }
await same('フィルのつまみの近くから払う'); console.log('  選択', await sel(page))
// 長押し中に動かす → 開かずスクロール
await reset(); await page.evaluate(() => window.__t.log.length = 0); c = await cellAt(page, 9, 'd3'); await f.down(c); await sleep(250); for (let i = 1; i < 8; i++) { await f.move({ x: c.x, y: c.y - i * 12 }); await sleep(20) } await sleep(400); check('長押し中に動かすとバーは出ない', (await bar(page)) === null); await f.up(); await sleep(300); check('スクロールになる', (await scroll(page)).y > 20, await scroll(page)); await same('長押し中に動かす')
// 長押しで開いた後に動かす
await reset(); c = await cellAt(page, 9, 'd3'); await f.down(c); await sleep(600); check('長押しで開く', !!(await bar(page))); const y0 = (await scroll(page)).y; for (let i = 1; i < 8; i++) { await f.move({ x: c.x, y: c.y - i * 14 }); await sleep(20) } const y1 = (await scroll(page)).y; await f.up(); await sleep(300); console.log('  開いた後に動かす', y0, y1, !!(await bar(page)), await sel(page)); await same('開いた後に動かす')
if (await bar(page)) { const h = await cellAt(page, 12, 'd3'); await f.tap(h); check('外を押すとバーが閉じる', (await bar(page)) === null); console.log('  外を押した後の選択', await sel(page)) }
// 2 本指
await reset(); const p1 = await cellAt(page, 4, 'd3'), p2 = await cellAt(page, 9, 'd4')
await f.send('touchStart', [{ x: p1.x, y: p1.y, id: 1 }]); await f.send('touchStart', [{ x: p1.x, y: p1.y, id: 1 }, { x: p2.x, y: p2.y, id: 2 }]); await sleep(700); console.log('  2 本指で押さえる', !!(await bar(page)), await sel(page))
for (let i = 1; i <= 8; i++) { await f.send('touchMove', [{ x: p1.x, y: p1.y - i * 5, id: 1 }, { x: p2.x, y: p2.y + i * 5, id: 2 }]); await sleep(16) } await f.send('touchEnd', []); await sleep(400); await same('2 本指'); console.log('  その後', !!(await bar(page)), await sel(page), await page.evaluate(() => visualViewport.scale))
if (await bar(page)) await page.keyboard.press('Escape')
await sleep(200)
if (process.env.NEW) { await page.reload(); await page.waitForSelector('.ssg-root--touch'); await sleep(700) }
// つまみを引きながら別の指
await reset(); c = await cellAt(page, 4, 'd3'); await f.tap(c); m = await marks(page); if (!m.end) { console.log('  つまみが無い', await sel(page), await page.evaluate(() => visualViewport.scale)) } else {
const e0 = m.end; const g = await cellAt(page, 8, 'd4'); const other = await cellAt(page, 10, 'name')
await f.send('touchStart', [{ x: e0.x, y: e0.y, id: 1 }]); for (let i = 1; i <= 5; i++) { await f.send('touchMove', [{ x: e0.x + (g.x - e0.x) * i / 10, y: e0.y + (g.y - e0.y) * i / 10, id: 1 }]); await sleep(16) }
await f.send('touchStart', [{ x: e0.x + (g.x - e0.x) / 2, y: e0.y + (g.y - e0.y) / 2, id: 1 }, { x: other.x, y: other.y, id: 2 }]); await sleep(60)
for (let i = 6; i <= 10; i++) { await f.send('touchMove', [{ x: e0.x + (g.x - e0.x) * i / 10, y: e0.y + (g.y - e0.y) * i / 10, id: 1 }, { x: other.x, y: other.y, id: 2 }]); await sleep(16) }
await f.send('touchEnd', [{ x: g.x, y: g.y, id: 1 }]); await sleep(40); await f.send('touchEnd', []); await sleep(300); console.log('  引きながら別の指の後の選択', await sel(page)); await same('引きながら別の指')
}
// フィルを引きながら別の指
await reset(); c = await cellAt(page, 4, 'd3'); await f.tap(c); m = await marks(page); const e1 = m.fill; const g2 = await cellAt(page, 7, 'd3'); const ot = await cellAt(page, 10, 'd4')
await f.send('touchStart', [{ ...e1, id: 1 }]); await sleep(180); for (let i = 1; i <= 6; i++) { await f.send('touchMove', [{ x: e1.x + 20, y: e1.y + (g2.y - e1.y) * i / 6, id: 1 }]); await sleep(16) }
await f.send('touchStart', [{ x: e1.x + 20, y: g2.y, id: 1 }, { x: ot.x, y: ot.y, id: 2 }]); await sleep(700); console.log('  フィル中に別の指で長押し: バー', !!(await bar(page))); await f.send('touchEnd', [{ x: e1.x + 20, y: g2.y, id: 1 }]); await sleep(40); await f.send('touchEnd', []); await sleep(400)
const fd = diff(r0, await rows(page)); console.log('  フィル中に別の指の後', fd, await sel(page), !!(await bar(page))); check('フィルは d3 の 5〜7 行だけ', fd.every((x) => /^[567]\.d3:/.test(x)), fd)
await page.evaluate(() => window.__t.shift.reset()); await sleep(200)
// 連打
if (await bar(page)) await page.keyboard.press('Escape')
c = await cellAt(page, 5, 'd5') ?? await cellAt(page, 5, 'd3'); for (let i = 0; i < 9; i++) { await f.down(c); await sleep(8); await f.up(); await sleep(25) } await sleep(400); console.log('  9 連打の後', await page.evaluate(() => document.activeElement.tagName + '.' + document.activeElement.className)); await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await same('連打')
check('コンソール', page.msgs.length === 0, page.msgs)
await done(b)
