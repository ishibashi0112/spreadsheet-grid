// 並べて呼ぶ(同じ tick)/ 順に呼ぶ(await)/ 1 フレーム空けて呼ぶ の 3 通りで、set_view・set_advanced_filter の後の read_rows / get_view が新しい条件を読むか
import { open, waitHandle, short } from './lib.mjs'
const path = process.argv[2] ?? '/'
const { browser, page } = await open(path)
await waitHandle(page)
await page.waitForTimeout(1200)
const sv = (v) => ({
  mode: 'replace',
  filters: [{ column: 'category', op: 'in', value: null, values: [v], to: null, join: null }],
  sort: [{ column: 'qty', direction: 'desc' }],
  search: null, hide: [], show: [],
})
const run = (how, first, second) => page.evaluate(async ([how, first, second]) => {
  const ex = window.agentTools.execute
  let a, b
  if (how === 'parallel') {
    const p1 = ex(first[0], first[1]); const p2 = ex(second[0], second[1]); [a, b] = await Promise.all([p1, p2])
  } else if (how === 'sequential') {
    a = await ex(first[0], first[1]); b = await ex(second[0], second[1])
  } else {
    const p1 = ex(first[0], first[1]); await new Promise((r) => requestAnimationFrame(r)); const p2 = ex(second[0], second[1]); [a, b] = await Promise.all([p1, p2])
  }
  return { a: a.rowCounts ?? a, b: b.ok ? { rowCounts: b.rowCounts, first: b.rows?.[0]?.cells, view: b.view?.filters, adv: b.view?.advancedFilter } : b }
}, [how, first, second])
const readRows = ['orders_read_rows', { start: 0, count: 1, columns: ['code', 'category', 'qty'] }]
for (const how of ['parallel', 'sequential', 'frame']) {
  for (const cat of ['家電', '書籍']) {
    const r = await run(how, ['orders_set_view', sv(cat)], readRows)
    console.log(how, cat, 'set_view→', JSON.stringify(r.a), 'read_rows→', JSON.stringify(r.b))
  }
}
const adv = (min) => ({ filter: { join: 'and', items: [{ column: 'price', op: 'greaterThanOrEqual', value: String(min), to: null, values: null }] } })
for (const how of ['parallel', 'sequential']) {
  const r = await run(how, ['orders_set_advanced_filter', adv(99000)], readRows)
  console.log(how, 'adv→', JSON.stringify(r.a), 'read_rows→', JSON.stringify(r.b))
  const r2 = await run(how, ['orders_set_advanced_filter', { filter: null }], ['orders_get_view', {}])
  console.log(how, 'adv clear→', JSON.stringify(r2.a), 'get_view→', JSON.stringify(r2.b))
}
await browser.close()