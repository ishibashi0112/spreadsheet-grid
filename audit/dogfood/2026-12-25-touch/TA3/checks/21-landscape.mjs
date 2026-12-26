// 横向き(低い画面)でシートを開いたとき、持ち上げた表の下の方の行が描かれているか
import { launch, open, shot, cellAt, bar, sheet, tapBtn, done, sleep, scroll } from './lib.mjs'
const b = await launch()
for (const [vp, touchRow, y] of [[{ width: 740, height: 340 }, 2, 0], [{ width: 844, height: 390 }, 2, 0], [{ width: 844, height: 390 }, 7, 180], [{ width: 390, height: 844 }, 12, 0], [{ width: 390, height: 844 }, 4, 0]]) {
  const { ctx, page, f } = await open('tab=shift', { viewport: vp }); await page.evaluate((y) => document.querySelector('.ssg-scroll-container').scrollTo(240, y), y); await sleep(300)
  const c = await cellAt(page, touchRow, 'd3'); if (!c) { console.log(vp, '見えない'); await ctx.close(); continue }
  await f.press(c); await tapBtn(page, f, 'ほかの操作', '.ssg-touch-bar'); await sleep(900)
  const st = await page.evaluate(() => { const v = document.querySelector('.ssg-scroll-container'); const q = v.getBoundingClientRect(); const rs = [...document.querySelectorAll('.ssg-body-row[data-row-key]')].map((e) => e.getBoundingClientRect()); const lifted = [...document.querySelectorAll('.ssg-root *, .ssg-root')].filter((e) => { const t = getComputedStyle(e); return (t.translate !== 'none' || t.transform !== 'none') && /inner|root|scroll|body/.test(e.className) }).map((e) => [String(e.className).slice(0, 50), getComputedStyle(e).translate, getComputedStyle(e).transform]).slice(0, 5); return { view: [Math.round(q.top), Math.round(q.bottom)], 行の下端: Math.round(Math.max(...rs.map((r) => r.bottom))), 行の数: new Set([...document.querySelectorAll('.ssg-body-row')].map((e) => e.dataset.rowKey)).size, sheet: Math.round(document.querySelector('.ssg-touch-sheet').getBoundingClientRect().top), 表の下端: Math.round(document.querySelector('.ssg-root').getBoundingClientRect().bottom), lifted, scrollTop: v.scrollTop } })
  console.log(JSON.stringify(vp), 'row', touchRow, JSON.stringify(st)); await shot(page, `land-${vp.width}-${touchRow}`); await ctx.close()
}
await done(b)
