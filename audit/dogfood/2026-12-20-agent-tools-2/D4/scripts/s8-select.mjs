// select_rows(serverSide): all / none / set / add / remove、絞り込み中の all、読み込んでいないキー
import { open, waitHandle, call, short } from './lib.mjs'
const path = process.argv[2] ?? '/'
const { browser, page } = await open(path)
await waitHandle(page)
await page.waitForTimeout(1200)
const model = () => page.evaluate(() => {
  const h = window.__app.grid()
  return { model: h.getRowSelection(), count: h.getSelectedRowCount(), ui: document.querySelectorAll('.ssg-row-header-cell input[type=checkbox]:checked, [aria-checked="true"]').length }
})
const step = async (label, input) => {
  const r = await call(page, 'orders_select_rows', input)
  console.log(label, '→', short(r.out, 500), short(await model(), 400))
}
await step('set unloaded keys [50000, 70000] (fresh)', { action: 'set', keys: ['50000', '70000'] })
await step('add loaded [1,2,3]', { action: 'add', keys: ['1', '2', '3'] })
await step('add again [1]', { action: 'add', keys: ['1'] })
await step('remove [2, 424242]', { action: 'remove', keys: ['2', '424242'] })
await step('all', { action: 'all', keys: null })
await step('remove after all [5]', { action: 'remove', keys: ['5'] })
const gv = await call(page, 'orders_get_view', {})
console.log('get_view.rowSelection', short(gv.out.view.rowSelection))
await step('none', { action: 'none', keys: null })
await step('set with keys null', { action: 'set', keys: null })
await step('all with keys', { action: 'all', keys: ['1'] })
await step('201 keys', { action: 'set', keys: Array.from({ length: 201 }, (_, i) => String(i + 1)) })
// 絞り込み中の all(serverSide)
await call(page, 'orders_set_view', { mode: 'replace', filters: [{ column: 'category', op: 'in', value: null, values: ['家電'] , to: null, join: null }, { column: 'status', op: 'in', value: null, values: ['キャンセル'], to: null, join: null }], sort: null, search: null, hide: [], show: [] })
const counts = (await call(page, 'orders_get_view', {})).out.rowCounts
console.log('filtered rowCounts', short(counts))
await step('all while filtered (~5k)', { action: 'all', keys: null })
const gv2 = await call(page, 'orders_get_view', {})
console.log('get_view.rowSelection', short(gv2.out.view.rowSelection))
// 見出しのチェックボックスを押したときと比べる
await step('none', { action: 'none', keys: null })
await page.locator('.ssg-corner-cell input[type=checkbox], [aria-label*="すべての行"]').first().click().catch((e) => console.log('header click failed', String(e).slice(0, 200)))
await page.waitForTimeout(300)
console.log('header checkbox click →', short(await model(), 400))
await page.screenshot({ path: '/tmp/dogfood/D4-shots/s8-select-filtered.png' })
// 条件を外したら選択は?
await call(page, 'orders_set_view', { mode: 'replace', filters: [], sort: null, search: null, hide: [], show: [] })
console.log('after clearing filter', short(await model(), 400))
await step('all while filtered (no filter now)', { action: 'none', keys: null })
await call(page, 'orders_set_view', { mode: 'replace', filters: [{ column: 'category', op: 'in', value: null, values: ['家電'], to: null, join: null }], sort: null, search: null, hide: [], show: [] })
await step('all while filtered (~20k)', { action: 'all', keys: null })
await browser.close()