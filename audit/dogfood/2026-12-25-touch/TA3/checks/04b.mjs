import { launch, open, shot, cellAt, marks, bar, done, sel, sleep, scroll } from './lib.mjs'
const b = await launch()
const { page, f } = await open(`tab=shift`)
const el = (p) => page.evaluate((p) => { const e = document.elementFromPoint(p.x, p.y); const b = e.getBoundingClientRect(); return e.className + ' ' + [b.left, b.top, b.right, b.bottom].join() }, p)
await page.evaluate(() => { for (const t of ['pointerdown','pointercancel','pointerup','contextmenu','touchstart','scroll']) window.addEventListener(t, (e) => window.__t.log.push(t + ':' + e.target.className + ':' + e.defaultPrevented), true) })
await page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollTo(240, 0)); await sleep(300)
await f.tap(await cellAt(page, 6, 'd3')); let m = await marks(page); await f.drag(m.end, await cellAt(page, 8, 'd4')); console.log(await sel(page), await marks(page))
let c = await cellAt(page, 9, 'd3'); console.log('row9', c, await el(c))
for (const ms of [600, 600]) { await f.down(c); await sleep(ms); console.log('bar', !!(await bar(page))); await f.up(); await sleep(300) ; await page.keyboard.press('Escape'); await sleep(200); console.log(await sel(page)) }
console.log(await page.evaluate(() => window.__t.log.splice(0)))
// 250ms 待って動かす
c = await cellAt(page, 12, 'd3'); await f.down(c); await sleep(250); for (let i = 1; i < 12; i++) { await f.move({ x: c.x, y: c.y - i * 12 }); await sleep(20) } console.log('scroll', await scroll(page)); await f.up(); await sleep(300); console.log('scroll', await scroll(page))
console.log(await page.evaluate(() => window.__t.log.splice(0).slice(0, 30)))
await done(b)
