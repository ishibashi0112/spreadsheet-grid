// カードでの: 適用中の列フィルターの編集 / 並び替えの追加 / セル内検索 / 絞り込みから外れる保存
import { launch, open, sleep, R, diff } from './lib.mjs'
const q = process.argv[2] ?? ''; const b = await launch(); const r = new R('12 ' + q)
const s = await open(b, { query: q }); const base = await s.rows()
const count = () => s.page.evaluate(() => document.querySelector('.ssg-root').innerText.match(/行 [\d, /]+/)?.[0])
await s.ev((a) => a.grid().applyState({ filters: { columnFilters: { status: { kind: 'set', excludedKeys: ['ok', 'watch', 'repair'] } } } })); await sleep(500)
console.log('  applyState 後', await count(), JSON.stringify(await s.ev((a) => a.grid().getState().filters)))
await s.ev((a) => a.grid().applyState({ filters: { columnFilters: { measure: { kind: 'number', operator: 'gte', value: 50 } } } })); await sleep(400)
console.log('  測定値 >= 50', await count(), JSON.stringify(await s.ev((a) => a.grid().getState().filters)))
await s.tapEl(s.page.locator('.ssg-root button', { hasText: '絞り込み' })); await sleep(500)
await s.shot('12-manager' + q.replace(/\W/g, ''))
const btns = await s.page.locator('.ssg-toolpanel button').evaluateAll((x) => x.map((e) => e.getAttribute('aria-label') || e.textContent)); console.log('  ボタン', btns)
const edit = s.page.locator('.ssg-toolpanel button[aria-label*="編集"]'); if (await edit.count()) { await s.tapEl(edit.first()); await sleep(700); r.check('適用中の列フィルターを編集できる', await s.page.locator('.ssg-filter-popover').count() > 0) } else console.log('  編集のボタンが無い')
await s.page.evaluate(() => [...document.querySelectorAll('.ssg-toolpanel button')].find((e) => e.textContent.trim() === '並び替え')?.click()); await sleep(400)
await s.tapEl(s.page.locator('.ssg-toolpanel button', { hasText: '基準を追加' })); await sleep(500); await s.shot('12-sort' + q.replace(/\W/g, ''))
console.log('  並び替え', JSON.stringify(await s.ev((a) => a.grid().getState().sort)))
r.check('並び替えの追加', (await s.ev((a) => a.grid().getState().sort))?.length > 0)
for (let i = 0; i < 3 && await s.page.locator('.ssg-popover').filter({ visible: true }).count(); i++) { await s.page.keyboard.press('Escape'); await sleep(300) }
// 絞り込みから外れる保存: measure>=50 の 1 件目を 10 に
await s.tap(195, 420); await sleep(600); const f = await s.form(); const n0 = f?.text.match(/(\d+) \/ (\d+)/)?.[0]; const id = base.find((x) => x.name === f?.title)?.id
const nextTitle = await s.ev(() => null)
await s.field('measure').fill('10'); await s.main(); await sleep(400); const f2 = await s.form(); console.log('  外れる保存', f?.title, n0, '→', f2?.title, f2?.text.match(/(\d+) \/ (\d+)/)?.[0])
r.check('その行だけ書く', JSON.stringify(diff(base, await s.rows())) .startsWith(`["${id}.measure`) && diff(base, await s.rows()).length === 1, diff(base, await s.rows()))
await s.prev(); const f3 = await s.form(); console.log('  前へ', f3?.title ?? '一覧', f3?.text.match(/(\d+) \/ (\d+)/)?.[0]); if (await s.form()) await s.page.keyboard.press('Escape'); await sleep(400)
// 検索
await s.ev((a) => { a.grid().applyState({ filters: { columnFilters: {} }, sort: [] }); a.grid().openFind({ query: 'ボイラー' }) }); await sleep(700); await s.shot('12-find' + q.replace(/\W/g, ''))
console.log('  検索の当たり', await s.page.evaluate(() => [document.querySelector('.ssg-find-bar')?.innerText.replace(/\n/g, ' '), document.querySelectorAll('.ssg-find-mark').length]))
await s.ev((a) => { for (let i = 0; i < 12; i++) a.grid().findNext() }); await sleep(600); const cur = await s.page.evaluate(() => { const m = document.querySelector('.ssg-find-mark--current, [class*=find-mark--current]'); const g = m?.getBoundingClientRect(); return m ? [m.textContent, Math.round(g.top), innerHeight, m.closest('.ssg-card')?.getAttribute('aria-rowindex')] : null }); console.log('  12 個先', cur)
r.end(s); await b.close()