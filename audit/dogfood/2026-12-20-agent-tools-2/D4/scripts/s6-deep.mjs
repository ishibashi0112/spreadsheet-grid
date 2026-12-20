// read_rows の深い位置・go_to_row の遠い位置(serverSide の読み込み)
import { open, waitHandle, call, short } from './lib.mjs'
const path = process.argv[2] ?? '/'
const refetch = process.argv[3] ?? 'skeleton'
const { browser, page, consoleMessages } = await open(path + (refetch === 'keep' ? '?refetch=keep' : ''))
await waitHandle(page)
await page.waitForTimeout(1200)
const scrollTop = () => page.evaluate(() => document.querySelector('.ssg-scroll-container')?.scrollTop)
const serverRows = (start, count) => page.evaluate(([s, c]) => {
  const q = window.__app.stats.receivedQueries.at(-1)?.query ?? {}
  return window.__app.queryServer(q).slice(s, s + c).map((r) => r.code)
}, [start, count])
for (const start of [50000, 99990, 12345, 100000, 150000]) {
  const before = await page.evaluate(() => window.__app.stats.getRows)
  const r = await call(page, 'orders_read_rows', { start, count: 5, columns: ['code', 'qty'] })
  const after = await page.evaluate(() => window.__app.stats.getRows)
  const exp = await serverRows(start, 5)
  const got = r.out.ok ? r.out.rows.map((x) => x.cells[0]) : null
  console.log(`read_rows start=${start}: ${r.ms}ms getRows+${after - before} scrollTop=${await scrollTop()}`, short(r.out, 500), JSON.stringify(got) === JSON.stringify(exp) ? 'MATCH' : 'MISMATCH ' + JSON.stringify(exp))
}
// count の上限
const big = await call(page, 'orders_read_rows', { start: 0, count: 200, columns: ['code'] })
console.log('count 200 →', big.out.ok, big.out.rows?.length, 'more', big.out.more, big.ms, 'ms')
// 見せない列
const hid = await call(page, 'orders_read_rows', { start: 0, count: 2, columns: ['code', 'cost'] })
console.log('hidden col →', short(hid.out, 400))
// 絞り込み + 並び替えの後の深い位置
await call(page, 'orders_set_view', { mode: 'replace', filters: [{ column: 'status', op: 'in', value: null, values: ['受注', '出荷済'], to: null, join: null }], sort: [{ column: 'orderedAt', direction: 'desc' }, { column: 'code', direction: 'asc' }], search: null, hide: [], show: [] })
const fr = await call(page, 'orders_read_rows', { start: 40000, count: 3, columns: ['code', 'status', 'orderedAt'] })
const exp2 = await serverRows(40000, 3)
console.log('filtered deep →', fr.ms, 'ms', short(fr.out, 500), JSON.stringify(fr.out.rows?.map((x) => x.cells[0])) === JSON.stringify(exp2) ? 'MATCH' : 'MISMATCH ' + JSON.stringify(exp2))
// go_to_row の遠い位置
for (const index of [45000, 3, 49000]) {
  const g = await call(page, 'orders_go_to_row', { rowKey: null, index, column: 'qty' })
  await page.waitForTimeout(600)
  const state = await page.evaluate(() => {
    const h = window.__app.grid()
    const ac = h.getActiveCell()
    const activeEl = document.querySelector('.ssg-body-cell[aria-selected="true"], [data-ssg-active-cell]')
    return { ac, key: ac ? h.getRowKey(ac.row) : null, st: document.querySelector('.ssg-scroll-container')?.scrollTop }
  })
  const exp3 = await serverRows(index, 1)
  console.log(`go_to_row index=${index}: ${g.ms}ms`, short(g.out), 'active', JSON.stringify(state), 'server code at index', exp3[0])
  await page.screenshot({ path: `/tmp/dogfood/D4-shots/s6-goto-${index}.png` })
}
// rowKey で(読む道具があるので使える)
const gk = await call(page, 'orders_go_to_row', { rowKey: 777, index: null, column: null })
console.log('go_to_row rowKey 777 (filtered?) →', short(gk.out))
const gk2 = await call(page, 'orders_go_to_row', { rowKey: '1', index: null, column: 'memo' })
console.log('go_to_row rowKey "1" →', short(gk2.out))
const gk3 = await call(page, 'orders_go_to_row', { rowKey: null, index: 10_000_000, column: null })
console.log('go_to_row index huge →', short(gk3.out))
const sel = await call(page, 'orders_read_selection', {})
console.log('read_selection after go_to_row →', short(sel.out, 600))
console.log('console', short(consoleMessages.filter((m) => !m.text.includes('getPageInfo') && !m.text.includes('getGroupRows')), 3000))
await browser.close()