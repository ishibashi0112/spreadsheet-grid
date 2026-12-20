// 同じ道具の呼び出しを /lazy と全部入りで順に行い、結果を JSON に書き出す(後で diff)
import { writeFileSync } from 'node:fs'
import { open, waitHandle, call } from './lib.mjs'
const path = process.argv[2] ?? '/'
const outFile = process.argv[3]
const refetch = process.argv[4] ?? 'skeleton'
const { browser, page, consoleMessages } = await open(path + (refetch === 'keep' ? '?refetch=keep' : ''))
await waitHandle(page)
await page.waitForTimeout(1500)
const seq = [
  ['orders_get_view', {}],
  ['orders_read_rows', { start: 0, count: 5, columns: null }],
  ['orders_set_view', { mode: 'replace', filters: [
    { column: 'status', op: 'in', value: null, values: ['受注', '出荷準備'], to: null, join: null },
    { column: 'price', op: 'between', value: '20000', to: '60000', values: null, join: null },
    { column: 'customer', op: 'startsWith', value: '山田', values: null, to: null, join: null },
    { column: 'customer', op: 'endsWith', value: '機', values: null, to: null, join: 'or' },
  ], sort: [{ column: 'qty', direction: 'desc' }], search: null, hide: [], show: [] }],
  ['orders_read_rows', { start: 0, count: 5, columns: ['code', 'customer', 'status', 'qty', 'price'] }],
  ['orders_set_view', { mode: 'refine', filters: [{ column: 'cost', op: '>', value: '1', values: null, to: null, join: null }, { column: 'memo', op: 'notBlank', value: null, values: null, to: null, join: null }], sort: null, search: 'ORD', hide: ['memo'], show: [] }],
  ['orders_set_advanced_filter', { filter: { join: 'or', items: [{ column: 'qty', op: 'greaterThan', value: '190', to: null, values: null }, { column: 'orderedAt', op: 'onOrAfter', value: '2026-12-01', to: null, values: null }] } }],
  ['orders_get_view', {}],
  ['orders_read_rows', { start: 100, count: 5, columns: ['code', 'qty', 'orderedAt'] }],
  ['orders_go_to_row', { rowKey: null, index: 150, column: 'price' }],
  ['orders_read_selection', {}],
  ['orders_select_rows', { action: 'add', keys: null }],
  ['orders_select_rows', { action: 'all', keys: null }],
  ['orders_select_rows', { action: 'remove', keys: ['999999'] }],
  ['orders_get_view', {}],
  ['orders_select_rows', { action: 'none', keys: null }],
  ['orders_set_page', { page: 2, pageSize: null }],
  ['orders_open_rows', { target: 'groups', open: true, keys: null, column: null }],
  ['orders_read_changes', { start: 0, count: 5 }],
  ['orders_revert_changes', { rowKeys: null }],
  ['orders_set_advanced_filter', { filter: null }],
  ['orders_set_view', { mode: 'replace', filters: [], sort: null, search: null, hide: [], show: ['memo'] }],
  ['orders_read_rows', { start: 30000, count: 3, columns: ['code', 'status'] }],
  ['orders_get_view', {}],
]
const results = []
for (const [name, input] of seq) {
  const r = await call(page, name, input)
  results.push({ name, input, out: r.out })
}
const q = await page.evaluate(() => window.__app.stats.receivedQueries.filter((r) => !r.aborted).map((r) => JSON.stringify(r.query)))
const uniqQueries = [...new Set(q)]
writeFileSync(outFile, JSON.stringify({ results, uniqQueries, console: consoleMessages }, null, 1))
console.log('wrote', outFile, results.length, 'results', uniqQueries.length, 'queries', consoleMessages.length, 'console')
await browser.close()