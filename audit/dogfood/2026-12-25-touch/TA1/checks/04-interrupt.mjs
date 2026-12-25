// バー / シートを開いたまま行が届く・減る・並び替わる・向きが変わる・外れる・隠れる
import { launch, open, sleep, diffRows, Report } from './lib.mjs'
const tab = process.argv[2] ?? 'east'; const P = tab === 'east' ? 'E' : 'W'
const R = new Report('04-interrupt ' + tab); const b = await launch()
const app = (s, fn, arg) => s.page.evaluate(fn, arg)
const fresh = async () => { const s = await open(b, { tab }); await s.page.evaluate((t) => window.app[t].setRows((r) => r.map((x, i) => ({ ...x, counted: i * 3 + 1 }))), tab); await sleep(250); return s }
const desc = async (s) => `bar=${!!(await s.bar())} sheet=${!!(await s.sheet())} sel=${await s.selection()}`
const muts = {
  '上に 2 行届く': (t) => window.app[t].setRows((r) => [{ ...r[0], id: 'zz1', code: 'ZZ-1' }, { ...r[0], id: 'zz2', code: 'ZZ-2' }, ...r]),
  '対象の行が消える': (t) => window.app[t].setRows((r) => r.filter((x) => !/^[EW]5$/.test(x.id))),
  '逆順に並ぶ': (t) => window.app[t].setRows((r) => r.toReversed()),
  '全部消える': (t) => window.app[t].setRows(() => []),
  '値だけ届く': (t) => window.app[t].setRows((r) => r.map((x) => ({ ...x, stock: x.stock + 1 }))),
}
for (const how of ['bar', 'sheet']) for (const [name, fn] of Object.entries(muts)) {
  const s = await fresh()
  let c = await s.show(P + 5, 'counted'); await s.longPress(c.x, c.y)
  if (how === 'sheet') { await s.pressBar('ほかの操作'); await sleep(250) }
  await app(s, fn, tab); await sleep(400)
  const before = await s.rows()
  const d0 = await desc(s)
  let act = '閉じた'
  if (how === 'bar' && (await s.bar())) { act = '消すを押す'; await s.pressBar('消す') }
  if (how === 'sheet' && (await s.sheet())) { act = `シート「${(await s.sheet()).text.split('\n').slice(0, 2).join('/')}」で消す`; await s.pressSheet('消す') }
  await sleep(250)
  const d = diffRows(before, await s.rows())
  const good = d.length === 0 || (d.length === 1 && d[0].startsWith(`${P}5.counted`))
  R.check(`${how}: ${name} → ${act}`, good && s.errors.length === 0, `${d0} / ${await desc(s)} / ${d.slice(0, 4).join(' ')} ${s.errors.join('|').slice(0, 300)}`)
  if (name === '上に 2 行届く') await s.shot(`04-${how}-arrive`)
  await s.context.close()
}
await R.end(); await b.close()
