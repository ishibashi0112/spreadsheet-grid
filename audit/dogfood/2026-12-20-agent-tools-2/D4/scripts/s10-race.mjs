// 人が条件を変えた直後(問い合わせの 300ms の待ちの間)・取り直しの間(keep)に道具を呼ぶ
import { open, waitHandle, call, short } from './lib.mjs'
const path = process.argv[2] ?? '/'
const refetch = process.argv[3] ?? 'skeleton'
const { browser, page, consoleMessages } = await open(path + (refetch === 'keep' ? '?refetch=keep' : ''))
await waitHandle(page)
await page.waitForTimeout(1200)
// (a) applyState の直後の read_rows
const a = await page.evaluate(async () => {
  const h = window.__app.grid()
  h.applyState({ filters: { columnFilters: { category: { kind: 'set', mode: 'include', values: ['雑貨'] } } } })
  const loadingRightAfter = h.getRowCounts()
  const out = await window.agentTools.execute('orders_read_rows', { start: 0, count: 2, columns: ['code', 'category'] })
  return { loadingRightAfter, out }
})
console.log('(a) applyState → read_rows:', short(a, 800))
await page.waitForTimeout(1500)
// (b) refreshServerSide の直後の set_cells(keep なら取り直しの間は書けない)
const b = await page.evaluate(async () => {
  const h = window.__app.grid()
  const key = h.getRowKey(0)
  h.refreshServerSide()
  const counts = h.getRowCounts()
  const caps = h.getCapabilities()
  const out = await window.agentTools.execute('orders_set_cells', { edits: [{ rowKey: key, column: 'memo', value: 'refresh 中に書く ' + Date.now() % 1000 }] })
  return { key, counts, readOnly: caps.readOnly, out }
})
console.log('(b) refresh → set_cells:', short(b, 1200))
await page.waitForTimeout(1500)
// (c) set_view の後すぐ(順に呼ぶ) set_cells
const sv = await call(page, 'orders_set_view', { mode: 'replace', filters: [{ column: 'category', op: 'in', value: null, values: ['書籍'], to: null, join: null }], sort: null, search: null, hide: [], show: [] })
const rr = await call(page, 'orders_read_rows', { start: 0, count: 1, columns: ['code', 'memo'] })
const c = await call(page, 'orders_set_cells', { edits: [{ rowKey: rr.out.rows[0].key, column: 'memo', value: '書籍の先頭' }] })
console.log('(c) set_view → read_rows → set_cells:', short(sv.out), short(rr.out.rows), short(c.out))
// (d) 取り直しの間の get_view の features.readOnly
const d = await page.evaluate(async () => {
  const h = window.__app.grid()
  h.applyState({ filters: { columnFilters: { category: { kind: 'set', mode: 'include', values: ['衣料'] } } } })
  const samples = []
  for (let i = 0; i < 12; i += 1) {
    samples.push({ t: i * 100, loading: h.getRowCounts().loading, readOnly: h.getCapabilities().readOnly, shown: h.getRowCounts().shown })
    await new Promise((r) => setTimeout(r, 100))
  }
  return samples
})
console.log('(d) after applyState samples:', JSON.stringify(d))
console.log('console', short(consoleMessages.filter((m) => !m.text.includes('getPageInfo') && !m.text.includes('getGroupRows')), 3000))
await browser.close()