import { launch, open, shot, cellAt, marks, bar, sheet, btn, tapBtn, done, sel, sleep, rows, diff, scroll, check } from './lib.mjs'
const b = await launch()
const { page, f } = await open(`tab=shift`, { viewport: { width: 320, height: 568 } })
await page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollTo(330, 0)); await sleep(400)
await shot(page, 'narrow-0')
for (const [r, c] of [[4, 'd5'], [5, 'd6'], [3, 'd4']]) {
  const p = await cellAt(page, r, c); console.log(r, c, p && [p.l, p.r])
  if (!p || p.x > 310) continue
  await f.press(p); console.log(' bar', await bar(page), await sel(page)); await shot(page, `narrow-bar-${r}${c}`)
  await tapBtn(page, f, 'ほかの操作', '.ssg-touch-bar'); await sleep(300); await shot(page, `narrow-sheet-${r}${c}`); const s = await sheet(page); console.log(' sheet', s && [s.t, s.b])
  await tapBtn(page, f, '閉じる', '.ssg-touch-sheet'); await sleep(300)
}
await done(b)
