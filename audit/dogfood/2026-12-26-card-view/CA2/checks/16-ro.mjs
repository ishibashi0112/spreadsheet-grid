import { run, open, sleep, diff } from './lib.mjs'
await run('16-ro', async (b, r) => {
  const S = await open(b, '?screen=quotes'); const p = S.page; const ev = (f, a) => p.evaluate(f, a)
  const type = async (key, text) => { await S.tap(S.field(key)); await p.keyboard.press('Control+A'); await p.keyboard.press('Delete'); if (text) await p.keyboard.type(text); await sleep(60) }
  const R0 = await S.rows()
  const msg = async () => (await S.text()).split('\n').filter((t) => /元の値|保存|書けな|絞り込み|無くな|捨て/.test(t))
  await S.openCard(2); await type('item', 'RO'); await type('qty', '9'); await ev(() => window.app.setReadOnly(true)); await sleep(300)
  console.log('RO 直後: 題', await S.title(), '| main', await S.main().innerText(), '|', await msg()); await S.shot('ro1')
  await S.tap(S.main()); await sleep(500); console.log('main を押した: 題', await S.title(), await msg()); await S.shot('ro2')
  await S.tap(p.locator('.ssg-card-form-back')); await sleep(500); console.log('back', await S.form().count(), await msg())
  if (await S.form().count()) { await S.shot('ro3') }
  await S.context.close()
  const T = await open(b, '?screen=quotes'); const q = T.page
  const typeT = async (key, text) => { await T.tap(T.field(key)); await q.keyboard.press('Control+A'); await q.keyboard.type(text); await sleep(60) }
  // readOnly の間に払って戻る / 一覧
  await T.openCard(2); await typeT('item', 'RO'); await q.evaluate(() => window.app.setReadOnly(true)); await sleep(200); await T.tap(q.locator('.ssg-card-form-back')); await sleep(500); console.log('RO → 一覧: form', await T.form().count(), (await T.text()).split('\n').slice(-6))
  if (await T.form().count()) { await T.shot('ro4'); await T.tap(q.locator('.ssg-card-form button', { hasText: '捨て' })); await sleep(500) }
  await q.evaluate(() => window.app.setReadOnly(false)); await sleep(200)
  // locked + save
  await T.openCard(2); await typeT('item', 'LOCK'); await typeT('qty', '9'); await q.evaluate(() => window.app.setLocked(['item'])); await sleep(200)
  console.log('lock 直後', (await T.text()).split('\n').filter((t) => /元の値|書けな/.test(t)), '題', await T.title()); await T.tap(T.main()); await sleep(400); console.log('lock 保存', (await T.text()).split('\n').filter((t) => /元の値|書けな/.test(t)), '題', await T.title()); await T.shot('lock1')
  await T.tap(T.main()); await sleep(450); console.log('もう一度', diff(R0, await T.rows()))
  // 絞り込み
  await T.tap(q.locator('.ssg-card-form-back')); await sleep(500); await q.evaluate(() => window.app.setLocked([]))
  await T.tap(q.locator('.ssg-bar-input')); await q.keyboard.type('制御'); await sleep(700); console.log('件数', await q.evaluate(() => window.app.grid().getRowCounts()), await q.locator('.ssg-card').allInnerTexts().then((t) => t.slice(0, 3)))
  const ids = await q.locator('.ssg-card').evaluateAll((e) => e.map((x) => Number(x.dataset.rowKey)))
  await T.openCard(ids[0]); await typeT('item', '別の名前'); await T.tap(T.main()); await sleep(600); console.log('保存して次へ → 題', await T.title(), '番号', (await T.text()).split('\n').slice(0, 3)); await T.shot('filter1')
  await T.tap(q.locator('.ssg-card-form-previous')); await sleep(500); console.log('前へ → 題', await T.title(), (await T.text()).split('\n').slice(0, 3))
  await T.tap(q.locator('.ssg-card-form-back')); await sleep(500)
  // 最後の 1 件を編集
  const last = 120 - 0; await T.shot('filter2'); console.log('一覧', await q.locator('.ssg-card').allInnerTexts().then((t) => t.slice(0, 2)))
  // 検索したまま表へ
  await q.evaluate(() => window.app.setView('table')); await sleep(400); console.log('表 件数', await q.evaluate(() => window.app.grid().getRowCounts()), await q.locator('.ssg-bar-input').inputValue())
  r.check('コンソール 0', [...S.errors, ...T.errors].length === 0, [...S.errors, ...T.errors])
})