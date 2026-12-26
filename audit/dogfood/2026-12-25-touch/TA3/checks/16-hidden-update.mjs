// 表を display:none で隠している間に表が更新される(行が届く / バーが閉じる)→ 見せたとき、つまみが選択の角に出ない
import { launch, open, shot, cellAt, marks, done, sel, sleep, scroll, check } from './lib.mjs'
const b = await launch()
const tabs = (process.env.TABS ?? 'shift').split(',')
for (const tab of tabs) for (const [act, x, y] of [['tap', 240, 0], ['tap', 240, 200], ['tap', 0, 200], ['press', 240, 0], ['tap', 0, 0]]) { const { page, f, ctx } = await open(`tab=${tab}`, { viewport: { width: 390, height: 844 } }); await page.evaluate(([x, y]) => document.querySelector('.ssg-scroll-container').scrollTo(x, y), [x, y]); await sleep(300); const col = x ? 'd3' : 'note'; const key = y ? 12 : 5; await f[act](await cellAt(page, key, col)); const m0 = await marks(page)
await page.evaluate(() => { document.querySelector('.grid-area').style.display = 'none' }); await sleep(300); if (act === 'tap') await page.evaluate(() => window.__t.shift.setRows((r) => r.map((x) => x.id === 1 ? { ...x, d9: '休み' } : x))); await sleep(200); await page.evaluate(() => { document.querySelector('.grid-area').style.display = '' }); await sleep(900); const m1 = await marks(page); await shot(page, `hidden-update-${act}-${x}-${y}`)
const c = await cellAt(page, key, col); const good = m1.start && Math.abs(m1.start.x - c.l) < 8 && Math.abs(m1.start.y - c.t) < 8 && m1.end && Math.abs(m1.end.x - c.r) < 8; check(`${tab} ${act} scroll=${x},${y}: 見せた後もつまみが角にある`, good, { 選択: await sel(page), 前: m0.start, 後: m1.start })
await page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollBy(0, 2)); await sleep(300); console.log('   2px スクロールした後', !!(await marks(page)).start); await ctx.close() }
await done(b)
