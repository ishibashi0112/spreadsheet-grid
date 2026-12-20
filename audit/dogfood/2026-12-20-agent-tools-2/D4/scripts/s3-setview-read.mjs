// set_view の直後の read_rows(同じ返事で並べて呼ぶ)が新しい条件の行を読むか。サーバーに届いた問い合わせも確かめる
import { open, waitHandle, call, short } from './lib.mjs'
const path = process.argv[2] ?? '/'
const refetch = process.argv[3] ?? 'skeleton'
const { browser, page, consoleMessages } = await open(path + (refetch === 'keep' ? '?refetch=keep' : ''))
await waitHandle(page)
await page.waitForTimeout(1200)
await page.evaluate(() => (window.__app.stats.receivedQueries.length = 0))

const setView = {
  mode: 'replace',
  filters: [
    { column: 'status', op: 'in', value: null, values: ['出荷準備'], to: null, join: null },
    { column: 'qty', op: '>=', value: '150', values: null, to: null, join: null },
    { column: 'qty', op: '<', value: '20', values: null, to: null, join: 'or' },
  ],
  sort: [{ column: 'price', direction: 'desc' }],
  search: null,
  hide: [],
  show: [],
}
// AI が 1 つの返事で 2 つの道具を並べて呼んだときと同じ(待たずに続けて呼ぶ)
const both = await page.evaluate(async (sv) => {
  const t0 = performance.now()
  const p1 = window.agentTools.execute('orders_set_view', sv)
  const p2 = window.agentTools.execute('orders_read_rows', { start: 0, count: 5, columns: ['code', 'status', 'qty', 'price'] })
  const [a, b] = await Promise.all([p1, p2])
  return { a, b, ms: Math.round(performance.now() - t0) }
}, setView)
console.log('parallel ms', both.ms)
console.log('set_view', short(both.a, 1500))
console.log('read_rows', short(both.b, 1500))
const expected = await page.evaluate(() => {
  const q = window.__app.stats.receivedQueries.at(-1)?.query
  const rows = window.__app.queryServer(q)
  return { q, total: rows.length, top: rows.slice(0, 5).map((r) => [r.code, r.status, r.qty, r.price]) }
})
console.log('server last query', JSON.stringify(expected.q))
console.log('server total', expected.total, 'top', JSON.stringify(expected.top))
const got = both.b.ok ? both.b.rows.map((r) => r.cells) : null
console.log('MATCH rows:', JSON.stringify(got) === JSON.stringify(expected.top.map((r) => r.map(String))))
console.log('count match:', both.a.rowCounts?.shown === expected.total, both.b.rowCounts?.shown === expected.total)
// 届いた問い合わせの一覧
const qs = await page.evaluate(() => window.__app.stats.receivedQueries.map((r) => ({ s: r.startIndex, e: r.endIndex, aborted: !!r.aborted, q: JSON.stringify(r.query).slice(0, 300) })))
console.log('received', qs.length, JSON.stringify(qs, null, 0).slice(0, 2500))
// 表の画面と比べる
await page.waitForTimeout(500)
const screen = await page.evaluate(() => [...document.querySelectorAll('[data-pane="center"].ssg-body-row')].slice(0, 5).map((r) => r.textContent))
console.log('screen first rows', JSON.stringify(screen))
const gv = await call(page, 'orders_get_view', {})
console.log('get_view.view', short(gv.out.view, 2000))
await page.screenshot({ path: `/tmp/dogfood/D4-shots/s3-${path.replace(/\W/g, '') || 'lazy'}-${refetch}.png` })
console.log('console', short(consoleMessages, 2000))
await browser.close()