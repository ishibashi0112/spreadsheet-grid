// 18-more の結合セルの NG の確かめ: つまみが結合の下端より上なのは、下端が見えている範囲の外だからか / 「消す」が無いのはなぜか
import { launch, open, shot, marks, bar, done, sleep, check, sel } from './lib.mjs'
const b = await launch(); const { page, f, ctx } = await open('tab=shift&span=cell')
const box = () => page.evaluate(() => { const s = document.querySelector('.ssg-scroll-container').getBoundingClientRect(); const e = document.querySelector('.ssg-body-cell--spanned').getBoundingClientRect(); const bars = [...document.querySelectorAll('[class*=bottom-bar],[class*=pager]')].map((x) => [x.className.slice(0, 40), x.getBoundingClientRect().top]); return { top: s.top, bottom: s.bottom, clientBottom: s.top + document.querySelector('.ssg-scroll-container').clientHeight, cell: [e.left, e.top, e.right, e.bottom], bars } })
let x = await box(); console.log(x); const p = { x: (x.cell[0] + x.cell[2]) / 2, y: x.cell[1] + 120 }
await f.tap(p); await sleep(200); console.log(await sel(page), await marks(page)); await shot(page, 'span-a')
await f.press(p); await sleep(200); console.log((await bar(page))); await shot(page, 'span-bar')
await page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollBy(0, 80)); await sleep(400); console.log(await box(), await marks(page)); await shot(page, 'span-b')
await ctx.close(); await done(b)
