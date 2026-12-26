// アプリの部品と: 絞り込みの画面・並べ替え・表へ切り替え・自分のカード・ダイアログの中・戻る・保存中の操作
import { launch, open, sleep, Report, diffRows } from './lib.mjs'
const b = await launch(); const R = new Report('c40')
{ const s = await open(b, {})
  await s.tap(s.page.getByRole('button', { name: /絞り込み/ })); await sleep(700); await s.shot('40-filterpanel')
  console.log((await s.page.locator('.ssg-toolpanel').innerText()).replace(/\n+/g, ' / ').slice(0, 400))
  await s.context.close() }
{ const s = await open(b, {})
  await s.tap(s.page.getByRole('button', { name: /並び替え/ })); await sleep(700); await s.shot('40-sortpanel')
  console.log((await s.page.locator('.ssg-toolpanel').innerText()).replace(/\n+/g, ' / ').slice(0, 300)); await s.context.close() }
{ const s = await open(b, {}); // 状態で絞り込み・並べ替え → 表 → カード
  await s.page.evaluate(() => window.app.main.grid().applyState({ filters: { globalText: '' , columnFilters: { category: { kind: 'set', mode: 'include', values: ['工具'] } } }, sort: [{ columnKey: 'bookQty', direction: 'desc' }] })); await sleep(500)
  const c1 = await s.page.evaluate(() => window.app.main.grid().getRowCounts()); const st = await s.page.evaluate(() => JSON.stringify(window.app.main.grid().getState()).slice(0, 400)); console.log('state', st, c1)
  const first = await s.page.locator('.ssg-card').first().getAttribute('data-row-key')
  await s.tap(s.page.locator('.switch label', { hasText: '表' })); await sleep(500); await s.shot('40-table')
  const firstT = await s.page.locator('.ssg-body-row').first().getAttribute('data-row-key'); R.check('表へ切り替えて同じ先頭', first === firstT && (await s.page.evaluate(() => window.app.main.grid().getRowCounts().shown)) === c1.shown, [first, firstT])
  await s.tap(s.page.locator('.switch label', { hasText: 'カード' })); await sleep(500); R.check('カードへ戻して同じ先頭', (await s.page.locator('.ssg-card').first().getAttribute('data-row-key')) === first); await s.context.close() }
{ const s = await open(b, { query: '?card=custom' }); await s.shot('40-custom'); const before = await s.rows()
  await s.tap(s.card('K000003')); await sleep(400); R.check('自分のカードを押すと開く', (await s.title()) === 'ケーブル 2sq M5 の編集'); await s.field('counted').fill('9'); await s.tap(s.btn('保存して次へ')); await sleep(300); await s.tap(s.page.getByRole('button', { name: '一覧', exact: true })); await sleep(400)
  R.check('自分のカードに新しい値', (await s.card('K000003').innerText()).includes('9'), (await s.card('K000003').innerText()).replace(/\n+/g, ' / ')); R.check('値', diffRows(before, await s.rows()).join() === 'K000003.counted: null→9'); await s.shot('40-custom-after'); await s.context.close() }
{ // ダイアログの中
  const s = await open(b, {}); await s.tap(s.page.getByRole('button', { name: 'その他' })); await sleep(300); await s.tap(s.page.getByRole('menuitem', { name: '追加の棚(ダイアログ)' })); await sleep(800)
  await s.page.waitForFunction(() => window.app.modal?.grid()?.getRowCounts); await s.shot('40-modal'); const m = Object.assign(Object.create(Object.getPrototypeOf(s)), s, { panel: 'modal' })
  const before = await m.rows(); const mainBefore = await s.rows()
  await m.tap(s.page.locator('.mantine-Modal-content .ssg-card').nth(1)); await sleep(500); await s.shot('40-modal-form')
  R.check('ダイアログの中から編集画面が開く', await s.formOpen(), await s.page.evaluate(() => { const f = document.querySelector('.ssg-card-form').getBoundingClientRect(); return [f.left, f.top, f.width, f.height, innerWidth, innerHeight, document.querySelector('.ssg-card-form').parentElement.className] }))
  await s.tap(s.field('counted')); await s.page.keyboard.type('31'); R.check('ダイアログの中で打てる(フォーカスの閉じ込めに負けない)', (await s.field('counted').inputValue()) === '31')
  await s.tap(s.field('staff')); await sleep(400); await s.tap(s.page.locator('.ssg-card-picker [role=option]').nth(2)); await sleep(300)
  await s.tap(s.btn('保存して次へ')); await sleep(400); R.check('ダイアログの表だけに書く', diffRows(before, await m.rows()).length === 2 && diffRows(mainBefore, await s.rows()).length === 0, diffRows(before, await m.rows()))
  await s.page.keyboard.press('Escape'); await sleep(500); R.check('Esc は編集画面だけを閉じ、ダイアログは残る', !(await s.formOpen()) && (await s.page.locator('.mantine-Modal-content').count()) === 1)
  await s.context.close() }
{ // 保存中(偽のサーバー)に続けて直す
  const s = await open(b, {}); await s.openCard('K000001'); await sleep(400); await s.field('counted').fill('1'); await s.tap(s.btn('保存して次へ')); await sleep(250); await s.tap(s.page.getByRole('button', { name: '一覧', exact: true })); await sleep(400)
  await s.tap(s.page.getByRole('button', { name: '保存', exact: true })); await sleep(150); await s.openCard('K000001'); await sleep(300); await s.field('counted').fill('2'); await s.tap(s.btn('保存して次へ')); await sleep(1700)
  const c = await s.changes(); R.check('送っている間に直した値は未保存のまま', JSON.stringify(c) === JSON.stringify([{ id: 'K000001', cols: ['counted'] }]) && (await s.saves())[0][0].values.counted === 1, c); await s.context.close() }
R.end(); await b.close()