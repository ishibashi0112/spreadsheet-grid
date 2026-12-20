// go_to_row の rowKey: 読み込み済みの行 / 読み込んでいない行(serverSide)
import { open, waitHandle, call, short } from './lib.mjs'
const path = process.argv[2] ?? '/'
const { browser, page } = await open(path)
await waitHandle(page)
await page.waitForTimeout(1200)
await call(page, 'orders_set_view', { mode: 'replace', filters: [{ column: 'status', op: 'in', value: null, values: ['受注', '出荷済'], to: null, join: null }], sort: [{ column: 'orderedAt', direction: 'desc' }, { column: 'code', direction: 'asc' }], search: null, hide: [], show: [] })
const pos = await page.evaluate(() => {
  const q = window.__app.stats.receivedQueries.at(-1)?.query ?? {}
  const rows = window.__app.queryServer(q)
  return { idx1: rows.findIndex((r) => r.id === 1), idx777: rows.findIndex((r) => r.id === 777), first: rows.slice(0, 3).map((r) => r.id), total: rows.length }
})
console.log('server positions', JSON.stringify(pos))
for (const key of [pos.first[1], String(pos.first[2]), 1, '1']) {
  const r = await call(page, 'orders_go_to_row', { rowKey: key, index: null, column: 'memo' })
  console.log('go_to_row rowKey', JSON.stringify(key), '→', r.ms, 'ms', short(r.out))
}
// 読み込み済みにしてから(index で移ってから rowKey で)
await call(page, 'orders_go_to_row', { rowKey: null, index: pos.idx1, column: null })
await call(page, 'orders_go_to_row', { rowKey: null, index: 0, column: null })
const r2 = await call(page, 'orders_go_to_row', { rowKey: 1, index: null, column: 'memo' })
console.log('after loading block: go_to_row rowKey 1 →', short(r2.out))
// select_rows でも同じか
const s = await call(page, 'orders_select_rows', { action: 'set', keys: ['1', String(pos.first[0]), '999999'] })
console.log('select_rows set [1, first, 999999] →', short(s.out))
await browser.close()