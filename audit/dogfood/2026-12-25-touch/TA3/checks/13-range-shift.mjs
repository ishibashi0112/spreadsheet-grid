// 勤務表: 範囲(2 行)を長押し → バー / シートを開いたまま先頭に 1 人増える・1 人減る・並び替わる → 各操作がどの行に効くか
import { launch, open, shot, cellAt, marks, bar, sheet, tapBtn, done, sel, sleep, rows, diff, check } from './lib.mjs'
const b = await launch(); const tab = process.env.TAB ?? 'shift'
const changes = {
  '先頭に 1 人': () => window.__t.shift.setRows((r) => [{ ...r[0], id: 900, name: '新人' }, ...r]),
  '先頭の 1 人が抜ける': () => window.__t.shift.setRows((r) => r.slice(1)),
  '押した行が抜ける': () => window.__t.shift.setRows((r) => r.filter((x) => x.id !== 4)),
  '並び替わる': () => window.__t.shift.grid().applyState({ sort: [{ columnKey: 'name', direction: 'desc' }] }),
}
for (const [cn, fn] of Object.entries(changes)) for (const [where, act] of [['bar', '消す'], ['bar', '貼り付け'], ['bar', 'コピー'], ['sheet', '消す'], ['sheet', 'ぜんぶ休みにする'], ['sheet', '2 行を削除']]) {
  const { page, f, ctx } = await open(`tab=${tab}&span=none`, { viewport: { width: 390, height: 844 } })
  await page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollTo(240, 0)); await sleep(250)
  await page.evaluate(() => navigator.clipboard.writeText('夜勤'))
  await f.tap(await cellAt(page, 4, 'd5') ?? await cellAt(page, 4, 'd4')); await f.drag((await marks(page)).end, await cellAt(page, 5, 'd4'))
  const col = 'd4'
  await f.tap(await cellAt(page, 4, col)); await f.drag((await marks(page)).end, await cellAt(page, 5, col)); const s0 = await sel(page)
  await f.press(await cellAt(page, 4, col)); if (where === 'sheet') { await tapBtn(page, f, 'ほかの操作', '.ssg-touch-bar'); await sleep(300) }
  await page.evaluate(fn); await sleep(700)
  const r0 = await rows(page); const keys = await page.evaluate(() => { const g = window.__t.shift.grid(); const s = g.getSelection(); return s?.range ? [g.getRowKey(s.range.start.row), g.getRowKey(s.range.end.row)] : null })
  const isOpen = where === 'bar' ? !!(await bar(page)) : !!(await sheet(page)); const title = (await sheet(page))?.text.slice(0, 40)
  if (cn === '先頭に 1 人' && where === 'sheet') await shot(page, 'shift-range-sheet'); if (cn === '先頭に 1 人' && where === 'bar') await shot(page, 'shift-range-bar')
  let out = '閉じた'
  if (isOpen) { try { await tapBtn(page, f, act, where === 'bar' ? '.ssg-touch-bar' : '.ssg-touch-sheet'); await sleep(400) } catch (e) { out = e.message } const d = diff(r0, await rows(page)); out = act === 'コピー' ? await page.evaluate(() => navigator.clipboard.readText()) + ' (4,5 の値 ' + r0.filter((r) => [4, 5].includes(r.id)).map((r) => r[col]) + ')' : JSON.stringify(d) }
  console.log(`${cn} | ${where} ${act} | 選択 ${s0} → 枠の行 ${keys} | 開いている ${isOpen} ${title ?? ''} | ${out}`)
  await ctx.close()
}
await done(b)
