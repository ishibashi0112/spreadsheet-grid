import { launch, open, sleep } from './lib.mjs'
const b = await launch()
for (const t of [1, 0]) for (const d of ['iPhone 13', 'Pixel 7']) { const { ctx, page, f } = await open('tab=shift&touch=' + t, { device: d }); await page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollTo(60, 0)); await sleep(200)
  const x = await page.evaluate(() => { const b = document.querySelector('.ssg-col-group-toggle').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 } }); await f.tap(x); await sleep(400)
  const tip = () => page.evaluate(() => [...document.querySelectorAll('.ssg-tooltip, [role=tooltip]')].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).opacity !== '0').map((e) => e.innerText)); const a = await tip(); await sleep(4000); console.log(d, 'touch=' + t, '0.4 秒後', a, '4.4 秒後', await tip()); await ctx.close() }
await b.close()
