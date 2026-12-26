// 展開行の中の表から縦にスワイプしたとき、外の表が動くか(touch あり / なし)
import { launch, open, shot, done, sleep } from './lib.mjs'
const b = await launch()
for (const q of ['touch=1', 'touch=0']) {
  const { page, f, ctx } = await open(`tab=sales&n=400&${q}`, { viewport: { width: 390, height: 844 } })
  const dt = await page.evaluate(() => { const e = document.querySelector('.ssg-detail-toggle'); const q = e.getBoundingClientRect(); return { x: q.x + q.width / 2, y: q.y + q.height / 2 } }); await f.tap(dt); await sleep(700)
  for (const [n, s] of [['中の見出し', '.lines .ssg-header-cell'], ['中のセル', '.lines .ssg-body-cell[data-ssg-col-key=qty]'], ['中のセル', '.lines .ssg-body-cell[data-ssg-col-key=item]'], ['中のセル', '.lines .ssg-body-cell[data-ssg-col-key=item]'], ['中の見出し', '.lines .ssg-header-cell'], ['中の表の外(展開行の余白)', '.lines'], ['外のセル', '.ssg-body-row[data-row-key="41"] .ssg-body-cell']]) {
    await page.evaluate(() => { for (const e of document.querySelectorAll('.ssg-scroll-container')) e.scrollTo(0, 0) }); await sleep(300)
    const p = await page.evaluate(([s, edge]) => { const e = document.querySelector(s); const q = e.getBoundingClientRect(); return edge ? { x: q.x + 2, y: q.y + 3 } : { x: q.x + q.width / 2, y: q.y + q.height / 2 } }, [s, s === '.lines'])
    await f.drag(p, { x: p.x, y: p.y - 200 }, { steps: 8, dt: 16 }); await sleep(600)
    console.log(q, n, JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('.ssg-scroll-container')].map((e) => [e.closest('.lines') ? 'inner' : 'outer', Math.round(e.scrollTop), e.scrollHeight - e.clientHeight, getComputedStyle(e).overscrollBehavior, getComputedStyle(e).touchAction]))))
  }
  await ctx.close()
}
await done(b)
