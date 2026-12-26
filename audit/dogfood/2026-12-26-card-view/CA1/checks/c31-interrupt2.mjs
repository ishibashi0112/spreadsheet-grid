import { launch, open, sleep, Report, diffRows } from './lib.mjs'
const b = await launch(); const R = new Report('c31')
const ID = 'K000006'
const ask = (s) => s.page.evaluate(() => document.querySelector('[role=alertdialog]')?.innerText.replace(/\n+/g, ' / ') ?? null)
const begin = async (q = '') => { const s = await open(b, { query: q }); await s.openCard(ID); await sleep(500); await s.field('counted').fill('55'); return s }
{ const s = await begin(); await s.page.evaluate((id) => window.app.main.setRows((p) => p.filter((r) => r.id !== id)), ID); await sleep(400)
  await s.tap(s.page.getByRole('button', { name: '一覧', exact: true })); await sleep(300); console.log('b 一覧:', await ask(s))
  await s.tap(s.page.getByRole('button', { name: '変更を捨てる' })); await sleep(500); R.check('b: 消えた行 → 一覧 → 捨てるで一覧へ', !(await s.formOpen())); await s.context.close() }
{ const s = await begin(); await s.page.evaluate((id) => window.app.main.setRows((p) => p.filter((r) => r.id !== id)), ID); await sleep(400)
  await s.tap(s.page.locator('.ssg-card-form-main')); await sleep(300); console.log('b 次へ:', await ask(s)); await s.tap(s.page.getByRole('button', { name: '変更を捨てる' })); await sleep(500)
  R.check('b: 消えた行 → 次へ → 捨てるで隣の行へ', (await s.title())?.includes('結束バンド M9') , await s.title()); await s.context.close() }
{ // 直していないとき行が消える
  const s = await open(b, {}); await s.openCard(ID); await sleep(500); await s.page.evaluate((id) => window.app.main.setRows((p) => p.filter((r) => r.id !== id)), ID); await sleep(400)
  console.log('b3 直していない:', await s.title(), await ask(s), await s.page.locator('.ssg-card-form-main').innerText()); await s.shot('31-gone-clean')
  await s.tap(s.page.locator('.ssg-card-form-main')); await sleep(400); console.log('   次へ →', await s.title()); await s.context.close() }
{ const s = await begin(); await s.opt('readOnly', true); await sleep(300); await s.tap(s.page.locator('.ssg-card-form-main')); await sleep(300); console.log('e 次へ:', await ask(s)); await s.shot('31-readonly'); await s.context.close() }
{ // 途中でその行だけ書けなくなる(canEditCell)
  const s = await begin(); const before = await s.rows(); await s.opt('frozen', ID); await sleep(300); console.log('frozen:', await s.page.locator('.ssg-card-form-main').innerText(), await s.page.evaluate(() => document.querySelector('.ssg-card-field--changed')?.className))
  await s.tap(s.page.locator('.ssg-card-form-main')); await sleep(300); console.log('  押した後', await ask(s), await s.page.locator('.ssg-card-form-note').allInnerTexts()); await s.shot('31-frozen'); R.check('frozen: 書かない', diffRows(before, await s.rows()).length === 0); await s.context.close() }
{ // f3 表に替わった後「続けて直す」→ 保存して次へ → 一覧
  const s = await begin(); const before = await s.rows(); await s.page.setViewportSize({ width: 844, height: 390 }); await sleep(700); await s.tap(s.page.getByRole('button', { name: '続けて直す' })); await sleep(400); await s.shot('31-table-behind')
  await s.tap(s.page.locator('.ssg-card-form-main')); await sleep(500); console.log('f3 保存して次へ:', await s.title(), diffRows(before, await s.rows())); 
  if (await s.formOpen()) { await s.tap(s.page.getByRole('button', { name: '一覧', exact: true })); await sleep(500) } ; R.check('f3: 閉じる', !(await s.formOpen())); await s.context.close() }
{ // 直しかけなしで表へ
  const s = await open(b, {}); await s.openCard('K000050'); await sleep(500); await s.page.setViewportSize({ width: 844, height: 390 }); await sleep(800)
  const st = await s.page.evaluate(() => { const g = window.app.main.grid(); const e = document.querySelector('.ssg-body-row[data-row-key="K000050"]'); return { form: !!document.querySelector('.ssg-card-form'), rowVisible: !!e && e.getBoundingClientRect().top < innerHeight && e.getBoundingClientRect().top > 0, active: g.getActiveCell?.() } })
  R.check('直しかけなし → 表: 同じ行が見える', !st.form && st.rowVisible, st); await s.shot('31-rotate-clean'); await s.context.close() }
{ // 選ぶ画面を開いている間に表へ / 行が消える
  const s = await open(b, {}); await s.openCard(ID); await sleep(500); await s.tap(s.field('staff')); await sleep(300); await s.page.evaluate((id) => window.app.main.setRows((p) => p.filter((r) => r.id !== id)), ID); await sleep(400)
  console.log('picker 中に行が消える:', await s.page.locator('.ssg-card-picker').count(), await s.page.locator('.ssg-card-form-note').allInnerTexts()); const before = await s.rows()
  if (await s.page.locator('.ssg-card-picker').count()) { await s.tap(s.page.getByRole('option').first()); await sleep(300) } ; R.check('picker 中に消えた行: ほかへ書かない', diffRows(before, await s.rows()).length === 0, await s.title()); await s.context.close() }
{ // 元に戻すを編集画面の途中で(アプリのボタン = API)
  const s = await open(b, {}); await s.openCard(ID); await sleep(500); await s.field('counted').fill('10'); await s.tap(s.btn('保存して次へ')); await sleep(300); await s.field('counted').fill('20'); await s.undo(); await sleep(400)
  R.check('次のカードの打ちかけ中に undo しても打ちかけが残る', (await s.field('counted').inputValue()) === '20' && (await s.row(ID)).counted === null, [await s.field('counted').inputValue(), (await s.row(ID)).counted])
  await s.tap(s.btn('保存して次へ')); await sleep(300); R.check('その後の保存', (await s.row('K000007')).counted === 20 && (await s.row(ID)).counted === null); await s.context.close() }
{ // openCard を開いている間に(通知を押した)
  const s = await begin(); const r = await s.openCard('K000100'); await sleep(400); console.log('openCard 中の openCard:', r, await ask(s)); await s.tap(s.page.getByRole('alertdialog').getByRole('button').first()); await sleep(400); R.check('保存して K000100 へ', (await s.row(ID)).counted === 55, await s.title())
  await s.page.evaluate(() => window.app.main.grid().closeCard()); await sleep(400); R.check('closeCard で閉じる', !(await s.formOpen())); await s.context.close() }
R.end(); await b.close()