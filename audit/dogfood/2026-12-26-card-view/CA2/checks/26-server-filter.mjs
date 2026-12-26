import { run, open, sleep, diff } from './lib.mjs'
await run('26-server-filter', async (b, r) => {
  const S = await open(b, '?screen=orders'); const p = S.page; const ev = (f, a) => p.evaluate(f, a)
  const srv = () => ev(() => window.app.server.rows.map((x) => ({ ...x })))
  const type = async (key, text) => { await S.tap(S.field(key)); await p.keyboard.press('Control+A'); await p.keyboard.press('Delete'); if (text) await p.keyboard.type(text); await sleep(60) }
  // カードでは列フィルターを足せない(28)ので、表で足してからカードへ戻す
  await ev(() => window.app.grid().applyState({ filters: { columnFilters: { status: { kind: 'set', values: ['手配中'] } } } })); await sleep(900); console.log('件数', await ev(() => window.app.grid().getRowCounts())); await S.shot('p-filter4')
  await S.tap(p.locator('button', { hasText: '絞り込み' })); await sleep(600); await S.shot('p-filter5'); const btns = await p.locator('.ssg-toolpanel button').evaluateAll((e) => e.map((x) => x.getAttribute('aria-label') ?? x.innerText)); console.log(btns)
  await S.tap(p.locator('.ssg-toolpanel button[aria-label*="編集"], .ssg-toolpanel button', { hasText: '✎' }).or(p.locator('.ssg-toolpanel button[aria-label*="編集"]'))).catch((e) => console.log('✎ なし')); await sleep(900); r.check('✎ で条件を直せる', (await p.locator('.ssg-filter-popover').count()) === 1)
  await S.tap(p.locator('.ssg-toolpanel button[aria-label*="閉じる"]')).catch(() => 0); await sleep(300)
  await S.tap(p.getByText('"手配中"').first()); await sleep(900); r.check('チップを押して条件を直せる', (await p.locator('.ssg-filter-popover').count()) === 1)
  // 並べ替え: 金額
  await S.tap(p.locator('button', { hasText: '並び替え' })); await sleep(500); await S.shot('p-sort'); await S.tap(p.locator('.ssg-toolpanel button', { hasText: '基準を追加' })); await sleep(300); const sel = p.locator('.ssg-toolpanel select').first(); console.log('並べ替えの select', await p.locator('.ssg-toolpanel select').count(), await sel.innerText().catch(() => '')); await sel.selectOption({ label: '金額' }); await sleep(900); await S.shot('p-sort2'); await S.tap(p.locator('.ssg-toolpanel button[aria-label*="閉じる"]')); await sleep(400); await S.shot('p-list')
  const names = await p.locator('.ssg-card').allInnerTexts(); console.log('先頭', names.slice(0, 3).map((t) => t.replace(/\n/g, ' ')))
  // 絞り込みの条件の列を変えて保存
  const R0 = await srv(); const ids = await p.locator('.ssg-card').evaluateAll((e) => e.map((x) => x.dataset.rowKey)); await S.openCard(ids[1]); const t = await S.title()
  await S.field('status').selectOption({ label: '請求済' }); await type('amount', '999999'); await S.tap(S.main()); await sleep(1500)
  console.log('保存後', await S.title(), (await S.text()).split('\n')[1], diff(R0, await srv())); r.check('正しい行に', diff(R0, await srv()).length === 2 && diff(R0, await srv()).every((d) => d.startsWith(ids[1] + '.')))
  await S.tap(p.locator('.ssg-card-form-back')); await sleep(500); await S.shot('p-after')
  // 表へ
  await S.tap(p.locator('button', { hasText: /^表$/ })); await sleep(900); console.log('表', await ev(() => window.app.grid().getRowCounts()), await ev(() => JSON.stringify(window.app.grid().getState().sort ?? window.app.grid().getState().sorting))); await S.shot('p-table')
  r.check('コンソール 0', S.errors.length === 0, S.errors)
})