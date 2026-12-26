// 指で絞り込み・並べ替え / 表 ⇔ カードで未保存・位置・下書き / 戻る / 保存で絞り込みから外れる
import { launch, open, sleep, Report, diffRows, devices } from './lib.mjs'
const b = await launch(); const R = new Report('c41')
{ const s = await open(b, {})
  await s.tap(s.page.getByRole('button', { name: /絞り込み/ })); await sleep(600)
  await s.page.locator('.ssg-toolpanel select').selectOption({ label: '区分' }); await sleep(700); await s.shot('41-filter-cat')
  const pop = s.page.locator('.ssg-filter-popover, [role=dialog]').last(); console.log((await pop.innerText()).replace(/\n+/g, ' / ').slice(0, 300))
  await s.context.close() }
{ const s = await open(b, {}) // 絞り込み中に、直した値で条件から外れる(確認済み = false だけを見ながら棚卸し)
  await s.page.evaluate(() => window.app.main.grid().applyState({ filters: { columnFilters: { category: { kind: 'set', mode: 'include', values: ['工具'] } } }, sort: [{ columnKey: 'bookQty', direction: 'desc' }] })); await sleep(400)
  const order = await s.page.evaluate(() => { const g = window.app.main.grid(); return g.getExportData({ scope: 'view', includeRowKeys: true }).rowKeys?.slice(0, 5) }); console.log('order', order)
  await s.tap(s.page.locator('.ssg-card').first()); await sleep(400); const before = await s.rows(); const t1 = await s.title()
  await s.page.locator('[data-ssg-card-field="category"]').selectOption('ねじ'); await s.tap(s.btn('保存して次へ')); await sleep(400); const t2 = await s.title(); const pos = await s.page.locator('.ssg-card-form header span').first().innerText()
  R.check('外れた行の次(元の 2 番目)が開く', order ? t2.length > 0 : true, [t1, t2, pos]); R.check('書いたのは 1 か所', diffRows(before, await s.rows()).length === 1, diffRows(before, await s.rows()))
  const openKey = await s.page.evaluate(() => document.querySelector('.ssg-card-form')?.getAttribute('data-row-key') ?? null); console.log('openKey', openKey, 'expect', order?.[1])
  const r2 = await s.row(order[1]); R.check('題名は 2 番目の行', t2.startsWith(r2.name), r2.name)
  await s.context.close() }
{ const s = await open(b, {}) // スクロールして表へ → カードへ: 同じ行が見えるか、未保存の印も
  await s.openCard('K000200'); await sleep(400); await s.field('counted').fill('7'); await s.tap(s.btn('保存して次へ')); await sleep(300); await s.tap(s.page.getByRole('button', { name: '一覧', exact: true })); await sleep(600)
  const vis = () => s.page.evaluate(() => [...document.querySelectorAll('[data-panel="main"] [data-row-key]')].filter(e => { const r = e.getBoundingClientRect(); return r.top > 180 && r.bottom < innerHeight - 30 }).map(e => e.dataset.rowKey))
  const v1 = await vis(); await s.shot('41-back-at-200')
  await s.tap(s.page.locator('.switch label', { hasText: '表' })); await sleep(700); const v2 = await vis(); await s.shot('41-table-200')
  await s.tap(s.page.locator('.switch label', { hasText: 'カード' })); await sleep(700); const v3 = await vis()
  R.check('編集画面から戻ると直した行のあたり', v1.includes('K000201') || v1.includes('K000200'), v1); R.check('表へ替えても同じあたり', v2.some(k => v1.includes(k)), v2); R.check('カードへ戻しても同じあたり', v3.some(k => v1.includes(k)), v3)
  R.check('未保存 1 のまま', (await s.changes()).length === 1); await s.context.close() }
{ const s = await open(b, {}) // カードをスクロールした位置(アクティブセルは無い)で表へ
  await s.drag({ x: 200, y: 600 }, { x: 200, y: 200 }, { steps: 6, stepMs: 10, holdEnd: 0 }); await sleep(1500)
  const vis = () => s.page.evaluate(() => [...document.querySelectorAll('[data-panel="main"] [data-row-key]')].filter(e => { const r = e.getBoundingClientRect(); return r.top > 180 && r.bottom < innerHeight - 30 }).map(e => e.dataset.rowKey))
  const v1 = await vis(); await s.tap(s.page.locator('.switch label', { hasText: '表' })); await sleep(700); const v2 = await vis(); R.check('スクロールしただけで表へ替えても同じあたり', v2.some(k => v1.includes(k)), [v1, v2]); await s.context.close() }
for (const dirty of [false, true]) { const s = await open(b, { device: devices['Pixel 7'] }) // 戻る(履歴)
  await s.page.evaluate(() => history.pushState({}, '', '?p=2')); await s.tap(s.card('K000002')); await sleep(400); if (dirty) await s.field('counted').fill('3')
  await s.page.goBack(); await sleep(600); console.log(`戻る dirty=${dirty}`, { form: await s.formOpen(), url: s.page.url(), alert: await s.page.getByRole('alertdialog').count() }); await s.context.close() }
R.end(); await b.close()