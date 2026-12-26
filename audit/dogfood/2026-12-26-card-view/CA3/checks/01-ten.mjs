// 上から 10 件、保存して次へで続ける。全行を比べる。元に戻す・やり直すの回数
import { launch, open, sleep, diff, R } from './lib.mjs'
const q = process.argv[2] ?? ''; const dev = process.argv[3] ?? 'iPhone 13'
const b = await launch(); const s = await open(b, { query: q, device: dev }); const r = new R('01-ten ' + q + ' ' + dev)
const before = await s.rows()
await s.tapEl(s.card('ポンプ 01')); await sleep(400)
const expect = []
const typeInto = async (k, v) => { await s.tapEl(s.field(k)); await s.page.keyboard.press('Control+A'); await s.page.keyboard.type(v) }
for (let i = 1; i <= 10; i++) {
  const f = await s.form()
  r.check(`${i} 題名`, f.title === before[i - 1].name && f.text.includes(`${i} / 300`), f.title)
  const n0 = (await s.log()).rowsChange
  const m = Math.round((30 + i * 1.1) * 10) / 10
  await typeInto('measure', String(m)); expect.push(`${i}.measure`)
  if (i % 2) { await s.field('status').selectOption({ label: i % 4 === 1 ? '良好' : '要観察' }) }
  if (i % 3 === 0) await s.tapEl(s.field('abnormal'))
  if (i === 2) { await s.tapEl(s.field('note')); await s.page.keyboard.type('一行目'); await s.page.keyboard.press('Enter'); await s.page.keyboard.type('二行目') }
  if (i === 3) await s.field('checkedAt').fill('2026-12-26T10:45')
  if (i === 4) { await s.field('nextDate').fill('2027-02-03'); await s.field('nextTime').fill('13:30') }
  if (i === 5) { await s.tapEl(s.field('staff')); await sleep(400); if (q === '') await s.shot('01-picker-multi'); 
    const opts = s.page.locator('.ssg-card-form [role=option]'); console.log('   候補', await opts.count()); await s.tapEl(opts.filter({ hasText: '佐藤' })); await s.tapEl(opts.filter({ hasText: '加藤' })); await s.tapEl(s.page.locator('.ssg-card-form button', { hasText: '完了' }).first()); await sleep(400) }
  if (i === 6) { await s.tapEl(s.field('place')); await sleep(400); await s.tapEl(s.page.locator('.ssg-card-form [role=option]', { hasText: '倉庫' })); await sleep(400) }
  if (i === 7) { await typeInto('name', '昇降機 改') }
  if (i === 4) { await s.main(); const f3 = await s.form(); r.check('要修理で所見なしは止まる', f3.title === before[3].name && f3.text.includes('要修理のときは所見を書いてください') && (await s.log()).rowsChange === n0, f3.main); await sleep(300); await s.shot('01-vrow'); console.log('   フォーカス', await s.page.evaluate(() => document.activeElement?.getAttribute('data-ssg-card-field'))); await typeInto('note', '部品を交換') }
  if (i === 8) { await s.field('nextDate').fill(''); await typeInto('note', '要交換') }
  const f2 = await s.form(); r.check(`${i} 保存して次へ`, f2.main === '保存して次へ', f2.main)
  await s.main(); await sleep(150)
  r.check(`${i} onRowsChange 1 回`, (await s.log()).rowsChange === n0 + 1, (await s.log()).rowsChange - n0)
}
r.check('11 件目', (await s.form()).title === before[10].name, (await s.form()).title)
const after = await s.rows(); const d = diff(before, after); console.log(d.join('\n'))
r.check('10 行だけ', d.every((x) => Number(x.split('.')[0]) <= 10))
await s.prev(); r.check('前へ', (await s.form()).title === after[9].name)
// 払って一覧へ戻る
const vp = s.page.viewportSize()
await s.drag({ x: 60, y: vp.height / 2 }, { x: vp.width - 30, y: vp.height / 2 + 5 }); await sleep(300)
r.check('払って一覧へ', (await s.form()) === null)
await s.shot('01-after-list')
const l0 = await s.log(); r.check('未保存 10 行', l0.unsaved === 10, l0)
for (let i = 0; i < 10; i++) { await s.tapEl(s.page.getByRole('button', { name: '元に戻す' })); }
await sleep(300); r.check('10 回で全部戻る', diff(before, await s.rows()).length === 0, diff(before, await s.rows())); r.check('未保存 0', (await s.log()).unsaved === 0, await s.log())
for (let i = 0; i < 10; i++) await s.tapEl(s.page.getByRole('button', { name: 'やり直す' }))
await sleep(300); r.check('10 回でやり直し', diff(after, await s.rows()).length === 0, diff(after, await s.rows()))
r.end(s); await b.close()