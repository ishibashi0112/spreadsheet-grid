// 右から左: つまみの角・広げる・フィル・バー・シート・端の自動スクロール
import { launch, open, shot, cellAt, marks, bar, sheet, tapBtn, done, sel, sleep, rows, diff, scroll, check } from './lib.mjs'
const b = await launch()
const { page, f } = await open(`tab=${process.env.TAB ?? 'shift'}&rtl=1`, { viewport: { width: 390, height: 664 } })
const r0 = await rows(page)
const S = 240
const reset = async () => { await page.evaluate((x) => document.querySelector('.ssg-scroll-container').scrollTo(x, 0), S); await sleep(300) }
await page.evaluate(() => { document.documentElement.dir = 'rtl' }); await reset()
let c = await cellAt(page, 3, 'd3'); await f.tap(c); let m = await marks(page)
check('始まりのつまみは左上・終わりは右下', Math.abs(m.start.x - c.l) < 10 && Math.abs(m.end.x - c.r) < 10 && m.start.y < c.y && m.end.y > c.y, [c, m])
await shot(page, 'rtl-tap')
let t = await cellAt(page, 5, 'd4'); await f.drag(m.end, t); check('左下へ広げる', (await sel(page)) === '2,5-4,6', await sel(page))
m = await marks(page); t = await cellAt(page, 2, 'd2'); await f.drag(m.start, t); check('始まりを右上へ', (await sel(page)) === '1,4-4,6', await sel(page))
await f.press(await cellAt(page, 3, 'd3')); await shot(page, 'rtl-bar'); let bb = await bar(page); check('バーは画面の中', bb && bb.l >= 0 && bb.r <= 390, bb)
await tapBtn(page, f, 'ほかの操作', '.ssg-touch-bar'); await sleep(350); await shot(page, 'rtl-sheet'); const s = await sheet(page); check('シート', !!s, s); 
await tapBtn(page, f, '閉じる', '.ssg-touch-sheet'); await sleep(250)
// フィル
await reset(); c = await cellAt(page, 3, 'd3'); await f.tap(c); m = await marks(page); t = await cellAt(page, 5, 'd3'); await shot(page, 'rtl-fillbefore')
await f.drag(m.fill, { x: m.fill.x, y: t.y }, { hold: 180 }); await sleep(300); let d = diff(r0, await rows(page)); check('フィルは 4・5 行の d3 だけ', d.length > 0 && d.every((x) => /^[45]\.d3:/.test(x)), d)
await page.evaluate(() => window.__t.shift.reset()); await sleep(200)
await reset(); c = await cellAt(page, 3, 'd3'); await f.tap(c); m = await marks(page); t = await cellAt(page, 3, 'd5'); if (t) { await f.drag(m.fill, { x: t.x, y: m.fill.y - 14 }, { hold: 180 }); await sleep(300); d = diff(r0, await rows(page)); check('横のフィルは d4・d5(左へ)', d.length > 0 && d.every((x) => /^3\.d[45]:/.test(x)), [d, await sel(page)]) }
await page.evaluate(() => window.__t.shift.reset())
// 端の自動スクロール
await reset(); c = await cellAt(page, 3, 'd3'); await f.tap(c); m = await marks(page); const x0 = (await scroll(page)).x
const area = await page.evaluate(() => { const b = document.querySelector('.ssg-scroll-container').getBoundingClientRect(); return { l: b.left, r: b.right } })
await f.drag(m.end, { x: area.r - 5, y: m.end.y - 15 }, { keep: true, dwell: 1200 }); const x1 = (await scroll(page)).x; await f.up(); await sleep(200); check('左の端で先の日付へ自動スクロール', x1 > x0 + 40, [x0, x1, await sel(page)])
check('コンソール', page.msgs.length === 0, page.msgs)
await done(b)
