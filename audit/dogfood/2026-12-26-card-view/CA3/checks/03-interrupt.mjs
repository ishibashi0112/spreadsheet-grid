// 編集画面を開いたまま、外で行・列・readOnly・見せ方が変わる
import { launch, open, sleep, diff, R } from './lib.mjs'
const q = process.argv[2] ?? ''; const base = process.argv[3]
const b = await launch(); const r = new R('03-interrupt ' + q)
const typeInto = async (s, k, v) => { await s.tapEl(s.field(k)); await s.page.keyboard.press('Control+A'); await s.page.keyboard.type(v) }
const all = []
async function scene(name, fn, opt = {}) {
  const s = await open(b, { query: q, ...(base ? { base } : {}), ...opt }); const before = await s.rows()
  await s.tapEl(s.card('受変電盤 01')); await s.page.waitForSelector('.ssg-card-form'); await sleep(500)
  try { await fn(s, before) } catch (e) { r.check(name + ' 例外', false, e.message.slice(0, 200)) }
  for (const e of s.errors) all.push(name + ': ' + e)
  await s.context.close()
}
const only = process.argv[4]
const run = (n, f, o) => (only && !n.includes(only) ? null : scene(n, f, o))
await run('外の更新', async (s, b0) => {
  await typeInto(s, 'measure', '77')
  await s.ev((a) => a.patch(3, { note: '外から', measure: 12, status: 'ok' })); await sleep(300)
  r.check('打ちかけは残る', (await s.field('measure').inputValue()) === '77', await s.field('measure').inputValue())
  r.check('触っていない欄は外の値', (await s.field('note').inputValue()) === '外から' && (await s.field('status').inputValue()) === '1', [await s.field('note').inputValue(), await s.field('status').inputValue()])
  await s.main(); r.check('外の値と打った値の両方', JSON.stringify(diff(b0, await s.rows()).sort()) === JSON.stringify(['3.measure: 27.4→77', '3.note: ""→"外から"', '3.status: "watch"→"ok"'].sort()), diff(b0, await s.rows()))
})
await run('連続の更新', async (s, b0) => {
  // 打っている間、毎 50ms で別の行と同じ行の別の欄が替わる
  await s.tapEl(s.field('note')); await s.ev((a) => { let i = 0; window.t = setInterval(() => { a.patch(3, { place: '別館 2F ' + i++ }); a.patch(5, { note: 'n' + i }) }, 40) })
  await s.page.keyboard.type('とても長い所見を打っている間に外から更新が続く', { delay: 25 }); await s.ev(() => clearInterval(window.t)); await sleep(200)
  r.check('連続の更新でも打った文字が落ちない', (await s.field('note').inputValue()) === 'とても長い所見を打っている間に外から更新が続く', await s.field('note').inputValue())
  r.check('フォーカスは所見のまま', await s.page.evaluate(() => document.activeElement?.getAttribute('data-ssg-card-field')) === 'note')
  await s.main(); r.check('所見が 3 に入る', (await s.rows())[2].note === 'とても長い所見を打っている間に外から更新が続く')
})
await run('並び替わり', async (s, b0) => {
  await typeInto(s, 'measure', '66'); await s.ev((a) => { a.reverse(); a.prepend(3) }); await sleep(300)
  const f = await s.form(); r.check('同じ行のまま', f.title === '受変電盤 01号' && f.text.includes('301 / 303'), f.text.slice(0, 30))
  await s.main(); const d = diff(b0, await s.rows()).filter((x) => !x.startsWith('new') && !x.startsWith('len')); r.check('3 の行だけ', d.join() === '3.measure: 27.4→66', d); r.check('次は 2 の行', (await s.form()).title === '送風機 01号', (await s.form()).title)
})
await run('行が消える', async (s, b0) => {
  await typeInto(s, 'measure', '66'); await s.ev((a) => a.remove(3)); await sleep(300); const f = await s.form()
  r.check('案内', f.text.includes('この行は表から無くなりました'), f.main); await s.shot('03-gone' + (q ? '-q' : ''))
  await s.main(); console.log('   消えた後に大きなボタン', (await s.form())?.title, (await s.form())?.main, await s.page.locator('[role=alertdialog]').allTextContents())
  r.check('別の行へ書かない', diff(b0.filter((x) => x.id !== 3), await s.rows()).length === 0, diff(b0, await s.rows()))
  await s.page.keyboard.press('Escape'); await sleep(500); console.log('   Esc の後', (await s.form())?.main, await s.page.locator('[role=alertdialog]').allTextContents())
  const d = s.page.getByRole('button', { name: '変更を捨てる' }); if (await d.isVisible()) await s.tapEl(d); await sleep(500); r.check('一覧へ戻れる', (await s.form()) === null)
})
await run('直していないで消える', async (s) => { await s.ev((a) => a.remove(3)); await sleep(300); console.log('  ', (await s.form()).main, (await s.form()).text.slice(0, 80).replace(/\n/g, '|')); await s.main(); r.check('次へで次の行', (await s.form())?.title === '冷却塔 01号', (await s.form())?.title) })
await run('全部消える', async (s) => { await typeInto(s, 'measure', '66'); await s.ev((a) => a.clear()); await sleep(400); console.log('  ', (await s.form())?.main, (await s.form())?.text.slice(0, 80).replace(/\n/g, '|')); await s.tapEl('.ssg-card-form-back'); const d = s.page.getByRole('button', { name: '変更を捨てる' }); if (await d.isVisible()) await s.tapEl(d); await sleep(500); r.check('0 件でも一覧へ', (await s.form()) === null) })
await run('絞り込みから外れる', async (s, b0) => {
  // アプリの絞り込み(rows を渡さない)で消える
  await typeInto(s, 'measure', '66'); await s.ev((a) => a.setPlace('本館 屋上')); await sleep(300); console.log('  ', (await s.form()).main, (await s.form()).text.slice(0, 60).replace(/\n/g, '|'))
  await s.main(); r.check('アプリの絞り込みで外れて保存しても別の行へ書かない', diff(b0, await s.rows()).length === 0, diff(b0, await s.rows()))
})
await run('表の絞り込みから外れる', async (s, b0) => {
  await s.tapEl('.ssg-card-form-back'); await sleep(400); await s.ev((a) => a.grid().applyState({ filters: { columnFilters: { status: { kind: 'set', values: ['watch'] } } } })); await sleep(400)
  console.log('   件数', await s.ev((a) => a.grid().getRowCounts())); await s.tapEl(s.card('受変電盤 01')); await sleep(400)
  const t1 = (await s.form()).text.slice(0, 30).replace(/\n/g, '|'); await s.field('status').selectOption({ label: '良好' }); await typeInto(s, 'measure', '61'); await s.main(); await sleep(200)
  r.check('保存で外れた後、次は並びの次', (await s.form()).title === '昇降機 01号', [t1, (await s.form()).title, (await s.form()).text.slice(0, 12)])
  await s.prev(); console.log('   前へ', (await s.form())?.title, (await s.form())?.text.slice(0, 12).replace(/\n/g, '|'))
  r.check('3 だけ', diff(b0, await s.rows()).join() === '3.status: "watch"→"ok",3.measure: 27.4→61', diff(b0, await s.rows()))
})
await run('readOnly', async (s, b0) => {
  await typeInto(s, 'measure', '66'); await s.ev((a) => a.setReadOnly(true)); await sleep(300); const f = await s.form(); console.log('   main', f.main, await s.field('measure').count()); await s.shot('03-readonly')
  await s.main(); console.log('   main 後', (await s.form())?.title, (await s.form())?.main, await s.page.locator('[role=alertdialog]').allTextContents()); r.check('書かない', diff(b0, await s.rows()).length === 0)
  await s.ev((a) => a.setReadOnly(false)); await sleep(300); console.log('   戻した後', (await s.form())?.title, (await s.form())?.main, await s.field('measure').inputValue().catch(() => null))
})
await run('readOnly フォーカス中', async (s, b0) => {
  await s.tapEl(s.field('note')); await s.page.keyboard.type('打ちかけ'); await s.ev((a) => a.setReadOnly(true)); await sleep(100); await s.page.keyboard.type('続き'); await s.ev((a) => a.setReadOnly(false)); await sleep(300)
  console.log('   所見', await s.field('note').inputValue().catch(() => null), (await s.form()).main)
})
await run('列が消える', async (s, b0) => {
  await typeInto(s, 'measure', '66'); await typeInto(s, 'note', '残る'); await s.ev((a) => a.setColSet('noStaff')); await sleep(300); const f = await s.form(); console.log('   main', f.main, await s.field('measure').count())
  await s.main(); await sleep(200); console.log('   後', (await s.form()).title, (await s.form()).text.slice(0, 80).replace(/\n/g, '|'), diff(b0, await s.rows()))
})
await run('列が変わる', async (s, b0) => {
  await typeInto(s, 'measure', '66'); await s.ev((a) => a.setColSet('nextNumber')); await sleep(300); r.check('打ちかけが残る', (await s.field('measure').inputValue()) === '66', await s.field('measure').inputValue()); r.check('新しい題', (await s.form()).text.includes('測定値(新)'))
  await typeInto(s, 'measure', '400'); await s.main(); r.check('新しい上限で書ける', diff(b0, await s.rows()).join() === '3.measure: 27.4→400', diff(b0, await s.rows()))
})
await run('欄に鍵', async (s, b0) => {
  await typeInto(s, 'measure', '66'); await typeInto(s, 'note', '残る'); await s.ev((a) => a.lock('measure')); await sleep(300); await s.main(); const f = await s.form(); r.check('案内', f.title === '受変電盤 01号' && f.text.includes('書けなくなった欄を元の値に戻しました'), f.text.slice(0, 80).replace(/\n/g, '|')); await sleep(400)
  await s.main(); r.check('残りを保存', diff(b0, await s.rows()).join() === '3.note: ""→"残る"', diff(b0, await s.rows()))
})
await run('表に替わる', async (s, b0) => {
  await typeInto(s, 'measure', '66'); await s.page.setViewportSize({ width: 844, height: 390 }); await sleep(600); console.log('   form', (await s.form())?.main, await s.page.locator('[role=alertdialog]').allTextContents(), await s.page.locator('.ssg-root--cards').count()); await s.shot('03-to-table')
  const v = s.page.getByRole('button', { name: '保存して一覧へ' }); if (await v.isVisible()) await s.tapEl(v); await sleep(600); r.check('表で保存される', diff(b0, await s.rows()).join() === '3.measure: 27.4→66', diff(b0, await s.rows())); r.check('表になる', (await s.page.locator('.ssg-root--cards').count()) === 0); await s.shot('03-to-table2')
  await s.page.setViewportSize({ width: 390, height: 664 }); await sleep(500); console.log('   戻す', (await s.form())?.title)
})
await run('回転して戻す', async (s, b0) => {
  await typeInto(s, 'measure', '66'); await s.page.setViewportSize({ width: 844, height: 390 }); await sleep(400); await s.page.setViewportSize({ width: 390, height: 664 }); await sleep(600)
  console.log('   ', (await s.form())?.title, (await s.form())?.main, await s.page.locator('[role=alertdialog]').allTextContents(), await s.field('measure').inputValue().catch(() => null)); await s.shot('03-rotate')
  r.check('打ちかけが残る', (await s.field('measure').inputValue().catch(() => null)) === '66')
})
await run('表が外れる', async (s, b0) => { await typeInto(s, 'measure', '66'); await s.ev((a) => a.setShown(false)); await sleep(400); r.check('外れる', (await s.form()) === null, await s.page.locator('.ssg-card-form').count()); console.log('  ', diff(b0, await s.rows()), await s.page.evaluate(() => [document.body.style.cssText, document.documentElement.style.cssText, document.querySelectorAll('[inert]').length, getComputedStyle(document.body).overflow])); await s.ev((a) => a.setShown(true)); await sleep(600); r.check('戻すと一覧', (await s.form()) === null && (await s.page.locator('.ssg-card').count()) > 0) })
await run('画面の切り替え', async (s, b0) => { await typeInto(s, 'measure', '66'); await s.page.evaluate(() => [...document.querySelectorAll('.titlebar button')].find((x) => x.textContent === '訪問').click()); await sleep(800); r.check('訪問の画面', (await s.form()) === null && (await s.page.locator('.titlebar h1').textContent()) === '訪問の予定') })
await run('選ぶ画面の間に消える', async (s, b0) => { await s.tapEl(s.field('staff')); await sleep(400); await s.ev((a) => a.setColSet('noStaff')); await sleep(300); r.check('選ぶ画面が閉じる', (await s.page.locator('.ssg-card-form [role=option]').count()) === 0); await s.ev((a) => a.setColSet('all')); await sleep(200); await s.tapEl(s.field('staff')); await sleep(400); await s.ev((a) => a.remove(3)); await sleep(300); const o = s.page.locator('.ssg-card-form [role=option]'); console.log('   行が消えた後の候補', await o.count(), (await s.form()).text.slice(0, 100).replace(/\n/g, '|')); })
r.check('知らせ・例外は 0', all.length === 0, [...new Set(all)].map((x) => x.slice(0, 500)))
r.end(); await b.close()