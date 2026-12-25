import { launch, open, shot, cellAt, scroll, done, sleep } from './lib.mjs'
const b = await launch()
const { page, f } = await open(`tab=shift&rtl=1`, { viewport: { width: 390, height: 664 } })
console.log(await scroll(page), await page.evaluate(() => { const e = document.querySelector('.ssg-scroll-container'); return [getComputedStyle(e).direction, e.scrollWidth, e.clientWidth, document.querySelector('.ssg-root').getAttribute('dir'), document.querySelector('.grid-area').getAttribute('dir')] }))
await shot(page, 'rtl-0'); const c = await cellAt(page, 5, 'note'); console.log(c)
await f.drag(c, { x: c.x + 150, y: c.y }); await sleep(500); console.log(await scroll(page)); await shot(page, 'rtl-1')
await page.evaluate(() => { document.querySelector('.ssg-scroll-container').scrollTo(-240, 0) }); await sleep(400); console.log(await scroll(page)); await shot(page, 'rtl-2')
await done(b)
