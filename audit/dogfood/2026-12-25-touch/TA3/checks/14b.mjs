import { launch, open, cellAt, done, sel, sleep } from './lib.mjs'
const b = await launch()
for (const act of ['tap', 'code']) { const o = await open(`tab=lazy`, { viewport: { width: 390, height: 844 }, wait: false, base: 'about:blank#' }); const { page, f } = o; const log = []; const t0 = Date.now()
await page.route(/\/(touch-|TouchLayer|localeTextTouch)/, async (r) => { const n = r.request().url().split('/').pop(); log.push(n + '@' + (Date.now() - t0)); await sleep(1500); await r.continue() })
await page.goto('http://127.0.0.1:7130/?tab=lazy'); await page.waitForFunction(() => window.__t?.shift?.grid?.()); await sleep(200); await page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollTo(240, 0)); await sleep(150)
if (act === 'tap') await f.tap(await cellAt(page, 4, 'd3')); else await page.evaluate(() => window.__t.shift.grid().selectCell(3, 5))
for (let i = 0; i < 8; i++) { await sleep(1000); console.log(act, Date.now() - t0, await sel(page), await page.evaluate(() => [!!document.querySelector('.ssg-root--touch'), [...document.querySelectorAll('.ssg-touch-handle-mark')].filter((e) => getComputedStyle(e).visibility !== 'hidden').length])) } console.log(log); await o.ctx.close() }
await done(b)
