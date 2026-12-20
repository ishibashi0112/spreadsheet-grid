// set_advanced_filter: サーバーに届く形・件数・誤りの扱い・get_view の見え方・画面(ツールパネル)
import { open, waitHandle, call, short } from './lib.mjs'
const path = process.argv[2] ?? '/'
const { browser, page, consoleMessages } = await open(path)
await waitHandle(page)
await page.waitForTimeout(1200)
const lastQuery = () => page.evaluate(() => window.__app.stats.receivedQueries.at(-1)?.query)
const serverCount = (q) => page.evaluate((q) => window.__app.queryServer(q).length, q)
const cases = [
  ['or of two', { join: 'or', items: [
    { column: 'price', op: 'greaterThanOrEqual', value: '95000', to: null, values: null },
    { column: 'qty', op: 'lessThan', value: '3', to: null, values: null },
  ] }],
  ['and + group + not ops', { join: 'and', items: [
    { column: 'category', op: 'noneOf', value: null, to: null, values: ['食品', '書籍'] },
    { column: 'customer', op: 'notContains', value: '商事', to: null, values: null },
    { join: 'or', items: [
      { column: 'orderedAt', op: 'between', value: '2026-03-01', to: '2026-03-31', values: null },
      { column: 'memo', op: 'equals', value: '至急', to: null, values: null },
    ] },
  ] }],
  ['startsWith/endsWith/blank', { join: 'or', items: [
    { column: 'code', op: 'endsWith', value: '0000', to: null, values: null },
    { column: 'memo', op: 'blank', value: null, to: null, values: null },
  ] }],
  ['date notEquals + number between', { join: 'and', items: [
    { column: 'orderedAt', op: 'notEquals', value: '2026-01-01', to: null, values: null },
    { column: 'qty', op: 'between', value: '10', to: '12', values: null },
    { column: 'status', op: 'anyOf', value: null, to: null, values: ['出荷済'] },
  ] }],
]
for (const [label, filter] of cases) {
  const r = await call(page, 'orders_set_advanced_filter', { filter })
  const q = await lastQuery()
  const expected = await serverCount(q)
  console.log(`[${label}] →`, short(r.out, 600))
  console.log('   server advancedFilter:', short(q?.advancedFilter, 900))
  console.log('   server count', expected, 'tool count', r.out.rowCounts?.shown, expected === r.out.rowCounts?.shown ? 'OK' : 'MISMATCH')
  const gv = await call(page, 'orders_get_view', {})
  console.log('   get_view.advancedFilter', short(gv.out.view.advancedFilter, 700))
  console.log('   otherConditions', short(gv.out.otherConditions))
}
// 誤り: 使えない条件が混ざると何も変えない
const before = await page.evaluate(() => JSON.stringify(window.__app.grid().getState().filters.advancedFilter))
const bad = await call(page, 'orders_set_advanced_filter', { filter: { join: 'and', items: [
  { column: 'price', op: 'contains', value: '1', to: null, values: null },
  { column: 'status', op: 'anyOf', value: null, to: null, values: ['存在しない'] },
  { column: 'qty', op: 'between', value: '10', to: null, values: null },
  { column: 'orderedAt', op: 'onOrAfter', value: '2026/13/40', to: null, values: null },
  { column: 'cost', op: 'greaterThan', value: '10', to: null, values: null },
  { join: 'or', items: [{ join: 'and', items: [] }] },
] } })
const after = await page.evaluate(() => JSON.stringify(window.__app.grid().getState().filters.advancedFilter))
console.log('[bad] →', short(bad.out, 2000))
console.log('   unchanged:', before === after)
// 空の items
const empty = await call(page, 'orders_set_advanced_filter', { filter: { join: 'and', items: [] } })
console.log('[empty items] →', short(empty.out, 600), short(await page.evaluate(() => window.__app.grid().getState().filters.advancedFilter)))
// ツールパネルの画面
await call(page, 'orders_set_advanced_filter', { filter: cases[1][1] })
await page.evaluate(() => window.__app.grid().openAdvancedFilter())
await page.waitForTimeout(1500)
await page.screenshot({ path: '/tmp/dogfood/D4-shots/s5-advanced-panel.png' })
const panelText = await page.evaluate(() => document.querySelector('[role="dialog"]')?.innerText?.slice(0, 1500))
console.log('panel', panelText)
// 人が見せない列(原価)で詳細フィルターを作ったとき
await page.evaluate(() => window.__app.grid().applyState({ filters: { advancedFilter: { join: 'and', items: [{ columnKey: 'cost', filter: { kind: 'number', raw: '50000 以上', parsed: { mode: 'comparison', operator: '>=', value: 50000 } } }] } } }))
await page.waitForTimeout(1500)
const gv2 = await call(page, 'orders_get_view', {})
console.log('[hidden-col adv] get_view.view.advancedFilter', short(gv2.out.view.advancedFilter), 'otherConditions', short(gv2.out.otherConditions), 'rowCounts', short(gv2.out.rowCounts))
const tryChange = await call(page, 'orders_set_advanced_filter', { filter: { join: 'and', items: [{ column: 'qty', op: 'greaterThan', value: '10', to: null, values: null }] } })
console.log('   try change →', short(tryChange.out))
const tryRemove = await call(page, 'orders_set_advanced_filter', { filter: null })
console.log('   try remove →', short(tryRemove.out), short(await page.evaluate(() => window.__app.grid().getState().filters.advancedFilter)))
console.log('console', short(consoleMessages.filter((m) => !m.text.includes('getPageInfo') && !m.text.includes('getGroupRows')), 3000))
await browser.close()