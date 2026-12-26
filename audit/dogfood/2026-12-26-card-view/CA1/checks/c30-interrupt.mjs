// 編集画面を開いて直しかけのまま、外で何かが起きる
import { launch, open, sleep, Report, diffRows } from './lib.mjs'
const b = await launch(); const R = new Report('c30')
const ID = 'K000006'
const asking = async (s) => (await s.page.getByRole('alertdialog').count()) > 0
const begin = async (q = '') => { const s = await open(b, { query: q }); await s.tap(s.card('K000002')); await sleep(400); await s.tap(s.btn('次へ')); await s.tap(s.btn('次へ')); await s.tap(s.btn('次へ')); await s.tap(s.btn('次へ')); await sleep(200); await s.field('counted').fill('55'); return s }
const note = (s) => s.page.evaluate(() => [...document.querySelectorAll('.ssg-card-form-note')].map((e) => e.textContent))
{ // a 外の更新(同じ行の別の列・ほかの行)
  const s = await begin(); R.check('K000006 を開いている', (await s.title()).includes('ラチェットレンチ') === false && (await s.title()).includes('段ボール'), await s.title())
  const before = await s.rows()
  await s.page.evaluate((id) => window.app.main.setRows((p) => p.map((r) => (r.id === id ? { ...r, shelf: 'X-11', note: '外から' } : r.id === 'K000007' ? { ...r, note: '外から7' } : r))), ID); await sleep(300)
  R.check('a: 外の値が見える', (await s.field('shelf').inputValue()) === 'X-11' && (await s.field('counted').inputValue()) === '55', await s.field('shelf').inputValue())
  await s.tap(s.btn('保存して次へ')); await sleep(300)
  const d = diffRows(before, await s.rows()); R.check('a: 外の値を残し counted だけ書く', d.length === 4, d); await s.context.close() }
{ // a2 外が同じ欄を変えた
  const s = await begin(); const before = await s.rows()
  await s.page.evaluate((id) => window.app.main.setRows((p) => p.map((r) => (r.id === id ? { ...r, counted: 77 } : r))), ID); await sleep(300)
  console.log('  a2 同じ欄を外が 77 に変えた後の欄:', await s.field('counted').inputValue(), await note(s))
  await s.tap(s.page.locator('.ssg-card-form-main')); await sleep(300)
  R.check('a2: 打ちかけが残り、保存すると自分の値', (await s.row(ID)).counted === 55, diffRows(before, await s.rows())); await s.context.close() }
{ // b 行が消える
  const s = await begin(); await s.page.evaluate((id) => window.app.main.setRows((p) => p.filter((r) => r.id !== id)), ID); await sleep(400)
  const before = await s.rows(); console.log('  b:', await note(s), await s.page.locator('.ssg-card-form-main').isDisabled(), await s.page.locator('.ssg-card-form-main').innerText(), await s.page.locator('.ssg-card-form header span').allInnerTexts())
  await s.shot('30-gone')
  await s.page.locator('.ssg-card-form-main').click({ force: true, timeout: 1500 }).catch(() => {}); await sleep(300)
  R.check('b: 消えた行には何も書かない', diffRows(before, await s.rows()).length === 0)
  if (await s.formOpen()) { await s.tap(s.page.getByRole('button', { name: '一覧', exact: true }).first()); await sleep(300); console.log('  b 戻る:', await asking(s), await s.page.getByRole('alertdialog').innerText().catch(() => '')) ; await s.shot('30-gone-ask'); if (await asking(s)) await s.tap(s.page.getByRole('button', { name: '変更を捨てる' })); await sleep(300) }
  R.check('b: 一覧へ戻れる', !(await s.formOpen())); await s.context.close() }
{ // c 並び替わる
  const s = await begin(); const before = await s.rows()
  await s.page.evaluate(() => window.app.main.setRows((p) => [...p].reverse())); await sleep(300)
  const pos = await s.page.locator('.ssg-card-form header span').innerText()
  await s.tap(s.btn('保存して次へ')); await sleep(300)
  const d = diffRows(before, await s.rows()); R.check('c: 並びが逆になっても同じ行へ', d.length === 1 && d[0] === `${ID}.counted: null→55`, { pos, d })
  R.check('c: 次は新しい並びの次(K000005)', (await s.title()).includes('ラチェットレンチ M7'), await s.title()); await s.context.close() }
{ // d 絞り込みから外れる
  const s = await begin(); const before = await s.rows()
  await s.page.evaluate(() => window.app.main.grid().applyState({ filters: { globalText: 'コンセント' } })); await sleep(700)
  console.log('  d:', await note(s), await s.page.locator('.ssg-card-form header').innerText(), await s.page.locator('.ssg-card-form-main').innerText()); await s.shot('30-filtered')
  await s.tap(s.page.locator('.ssg-card-form-main')); await sleep(400)
  const d = diffRows(before, await s.rows()); R.check('d: 外れた行にも正しく書く', d.length === 1 && d[0] === `${ID}.counted: null→55`, { d, title: await s.title() }); await s.context.close() }
{ // d2 保存した値で外れる(「数えた数が空」で絞っている)
  const s = await begin(); await s.context.close() }
{ // e readOnly
  const s = await begin(); const before = await s.rows()
  await s.opt('readOnly', true); await sleep(300)
  console.log('  e:', await note(s), 'main=', await s.page.locator('.ssg-card-form-main').innerText(), 'counted 欄:', await s.page.evaluate(() => [...document.querySelectorAll('.ssg-card-field')].find((e) => e.textContent.startsWith('数えた数'))?.outerHTML.slice(0, 300))); await s.shot('30-readonly')
  await s.tap(s.page.locator('.ssg-card-form-main')); await sleep(300)
  console.log('  e 押した後:', await note(s), await s.title())
  R.check('e: readOnly では書かない', diffRows(before, await s.rows()).length === 0)
  await s.opt('readOnly', false); await sleep(300)
  console.log('  e 書けるように戻した:', await s.title(), await s.field('counted').inputValue().catch(() => 'なし')); await s.context.close() }
{ // f 幅が変わって表に
  const s = await begin(); const before = await s.rows()
  await s.page.setViewportSize({ width: 844, height: 390 }); await sleep(700)
  R.check('f: 横向きで表に替わり、聞く', await asking(s), await s.page.getByRole('alertdialog').innerText().catch(() => '')); await s.shot('30-rotate')
  await s.tap(s.page.getByRole('alertdialog').getByRole('button').first()); await sleep(600)
  R.check('f: 保存で正しく書いて表に', diffRows(before, await s.rows()).join() === `${ID}.counted: null→55` && !(await s.formOpen()), diffRows(before, await s.rows())); await s.shot('30-rotate-after')
  await s.context.close() }
{ // f2 続けて直す → そのまま縦に戻す
  const s = await begin(); await s.page.setViewportSize({ width: 844, height: 390 }); await sleep(700)
  await s.tap(s.page.getByRole('button', { name: '続けて直す' })); await sleep(500)
  console.log('  f2 続けて直すの後:', await s.formOpen(), await asking(s), await s.page.evaluate(() => document.querySelector('.ssg-root').className.includes('cards')))
  await s.field('shelf').fill('B-22').catch(() => {}); await sleep(200)
  await s.page.setViewportSize({ width: 390, height: 664 }); await sleep(700)
  R.check('f2: 戻しても打ちかけがそのまま', (await s.formOpen()) && (await s.field('counted').inputValue()) === '55' && (await s.field('shelf').inputValue()) === 'B-22', await s.title())
  await s.context.close() }
{ // g 表が外れる
  const s = await begin(); await s.opt('mounted', false); await sleep(500)
  R.check('g: 外したら編集画面も無くなる', !(await s.formOpen())); await s.opt('mounted', true); await sleep(600)
  R.check('g: 出し直しても普通に使える', (await s.page.locator('.ssg-card').count()) > 0 && !(await s.formOpen())); R.check('g: エラーなし', s.errors.length === 0, s.errors); await s.context.close() }
{ // h 読み込み中
  const s = await begin(); const before = await s.rows(); await s.opt('loading', true); await sleep(300)
  await s.tap(s.page.locator('.ssg-card-form-main')); await sleep(400); console.log('  h:', await note(s)); R.check('h: 読み込み中は待つ', diffRows(before, await s.rows()).length === 0)
  await s.opt('loading', false); await sleep(500); R.check('h: 終わったら 1 回書く', diffRows(before, await s.rows()).join() === `${ID}.counted: null→55` && (await s.log('rows')).length === 1, await s.title()); await s.context.close() }
R.end(); await b.close()