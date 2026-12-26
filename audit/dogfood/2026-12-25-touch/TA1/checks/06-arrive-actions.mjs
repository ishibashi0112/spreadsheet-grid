// 範囲を選んで長押し → 上に 2 行届く → 各操作がどの行に効くか
import { launch, open, sleep, diffRows, Report } from './lib.mjs'
const tab = process.argv[2] ?? 'east'; const P = tab === 'east' ? 'E' : 'W'
const R = new Report('06-arrive ' + tab); const b = await launch()
const how = process.argv[3] ?? 'arrive'
const muts = {
  arrive: (t) => window.app[t].setRows((r) => [{ ...r[0], id: 'zz1', code: 'ZZ-1' }, { ...r[0], id: 'zz2', code: 'ZZ-2' }, ...r]),
  remove: (t) => window.app[t].setRows((r) => r.filter((x) => !/^[EW][12]$/.test(x.id))),
  middle: (t) => window.app[t].setRows((r) => r.filter((x) => !/^[EW]6$/.test(x.id))),
}
for (const range of [false, true]) for (const act of ['切り取り', 'コピー', '貼り付け', '消す', 'S:貼り付け', 'S:コピー', 'S:行を削除', 'S:行を挿入', 'S:メモを追加', 'S:数えた数に在庫数', 'S:で絞り込む']) {
  const s = await open(b, { tab })
  await s.page.evaluate((t) => window.app[t].setRows((r) => r.map((x, i) => ({ ...x, counted: i * 3 + 1 }))), tab); await sleep(200)
  await s.setClip('777')
  let c = await s.show(P + 5, 'counted'); await s.tap(c.x, c.y); await sleep(350)
  if (range) { await s.page.evaluate((t) => { const g = window.app[t].grid(); g.selectRange({ start: { row: 4, col: 4 }, end: { row: 6, col: 4 } }) }, tab); await sleep(200) }
  await s.longPress(c.x, c.y)
  const sheet = act.startsWith('S:'); const label = act.replace('S:', '')
  if (sheet) { await s.pressBar('ほかの操作'); await sleep(250) }
  await s.page.evaluate(muts[how], tab); await sleep(400)
  const before = await s.rows()
  let note = ''
  try {
    if (!(await s.bar()) && !(await s.sheet())) note = '閉じた'
    else if (sheet) await s.pressSheet(label); else await s.pressBar(label)
  } catch (e) { note = e.message.slice(0, 120) }
  await sleep(400)
  const d = diffRows(before, await s.rows()); const clip = await s.clip()
  const removed = before.filter((x) => !(new Set([])).has(x.id)).map((x) => x.id); const after = new Set((await s.rows()).map((x) => x.id)); const gone = removed.filter((x) => !after.has(x))
  const newAt = (await s.rows()).findIndex((x) => x.id.startsWith('new-'))
  const sel = await s.selection()
  const noteBox = await s.page.evaluate(() => { const e = document.querySelector('.ssg-note-editor'); return e ? e.innerText.slice(0, 40) : null })
  console.log(`${range ? '範囲 5-7' : 'セル 5  '} ${act} → ${note} diff[${d.slice(0, 5).join(' ')}] gone[${gone}] newAt=${newAt} clip=${JSON.stringify(clip.slice(0, 30))} sel=${sel} memo=${noteBox} ${s.errors.join('|').slice(0, 200)}`)
  await s.context.close()
}
R.end(); await b.close()
