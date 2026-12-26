// 2 ページ目でシート / バーを開いたままページが替わる(取り直し・人が減って最後のページへ寄る)。どこに効くか
import { launch, open, shot, cellAt, bar, sheet, tapBtn, done, sel, sleep, rows, diff } from './lib.mjs'
const b = await launch()
for (const how of ['setPage', 'shrink']) for (const at of ['bar', 'sheet']) { const { ctx, page, f } = await open('tab=shift'); await page.evaluate(() => window.__t.shift.grid().setPage(2)); await sleep(400); await page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollTo(240, 0)); await sleep(300)
  const key = await page.evaluate(() => [...document.querySelectorAll('.ssg-body-row[data-row-key]')][2].dataset.rowKey); await f.press(await cellAt(page, key, 'd4')); if (at === 'sheet') { await tapBtn(page, f, 'ほかの操作', '.ssg-touch-bar'); await sleep(300) }
  if (how === 'setPage') await page.evaluate(() => window.__t.shift.grid().setPage(0)); else await page.evaluate((k) => window.__t.shift.setRows((r) => r.filter((x, i) => i < 10 || x.id == k)), key)
  await sleep(500); const r0 = await rows(page); const sc = at === 'bar' ? '.ssg-touch-bar' : '.ssg-touch-sheet'
  const vis = !!(at === 'bar' ? await bar(page) : await sheet(page)); console.log(how, at, '押した行', key, '残っている', vis, '選択', await sel(page), 'ページ', await page.evaluate(() => JSON.stringify(window.__t.shift.grid().getPageInfo())), vis && at === 'sheet' ? (await sheet(page)).text.slice(0, 30) : ''); await shot(page, `page-${how}-${at}`)
  if (vis) { await tapBtn(page, f, '消す', sc); await sleep(250); console.log('   消す →', diff(r0, await rows(page))) } await ctx.close() }
await done(b)
