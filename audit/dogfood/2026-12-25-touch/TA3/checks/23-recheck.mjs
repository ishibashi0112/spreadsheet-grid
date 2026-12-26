// 11-arrive の async の NG の確かめ: 取り直しで値そのものが変わる作りなので、値の比べではなくグリッドの書き込みの通知(onRowsChange)で見る
import { launch, open, marks, done, sleep, check, salesRows } from './lib.mjs'
const b = await launch()
const { page, f, ctx } = await open('tab=sales&store=async&n=60&delay=1200', { viewport: { width: 390, height: 844 } })
await page.waitForSelector('.ssg-body-row[data-row-key]'); await sleep(300)
const a = await salesRows(page); await page.evaluate(() => window.__t.sales.refetch()); await sleep(1900); const c = await salesRows(page)
check('触らずに取り直しただけで値が変わる(台本の比べ方の都合)', a.filter((x, i) => x !== c[i]).length > 50, a.filter((x, i) => x !== c[i]).length)
console.log(await page.evaluate(() => Object.keys(window.__t).join()), await page.evaluate(() => JSON.stringify(window.__t.log ?? null)?.slice(0, 300)))
await ctx.close(); await done(b)
