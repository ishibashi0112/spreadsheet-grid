// set_cells(serverSide): 成功・保存の失敗(表が元へ戻る)・書けないセル・見せない列・読み込んでいない行
import { open, waitHandle, call, short } from './lib.mjs'
const path = process.argv[2] ?? '/'
const refetch = process.argv[3] ?? 'skeleton'
const { browser, page, consoleMessages } = await open(path + (refetch === 'keep' ? '?refetch=keep' : ''))
await waitHandle(page)
await page.waitForTimeout(1200)
const cellText = (rowKey, col) => page.evaluate(([k, c]) => {
  const row = document.querySelector(`[data-pane="center"].ssg-body-row[data-row-key="${k}"]`)
  const cell = row?.querySelector(`[data-col-key="${c}"], [data-column-key="${c}"]`)
  return cell?.textContent ?? row?.textContent ?? null
}, [rowKey, col])
const rr = await call(page, 'orders_read_rows', { start: 0, count: 3, columns: ['code', 'status', 'qty', 'memo'] })
console.log('before', short(rr.out.rows))
// 成功
let t0 = Date.now()
const ok = await call(page, 'orders_set_cells', { edits: [
  { rowKey: 1, column: 'status', value: 'キャンセル' },
  { rowKey: '2', column: 'qty', value: '42' },
  { rowKey: 3, column: 'memo', value: 'AI が書いた' },
] })
console.log('set_cells ok →', ok.ms, 'ms', short(ok.out, 800))
const srv = await page.evaluate(() => [1, 2, 3].map((id) => { const o = window.__app.serverOrder(id); return [o.status, o.qty, o.memo] }))
console.log('server after', JSON.stringify(srv), 'updates', short(await page.evaluate(() => window.__app.stats.lastUpdates)))
const rr2 = await call(page, 'orders_read_rows', { start: 0, count: 3, columns: ['code', 'status', 'qty', 'memo'] })
console.log('read after', short(rr2.out.rows))
console.log('row1 screen', await cellText(1, 'status'))
// 失敗(サーバーが断る)
await page.evaluate(() => { window.__app.server.failNextSaves = 1 })
const fail = await call(page, 'orders_set_cells', { edits: [
  { rowKey: 1, column: 'qty', value: '7' },
  { rowKey: 2, column: 'memo', value: '失敗するはず' },
] })
console.log('set_cells fail →', fail.ms, 'ms', short(fail.out, 800))
await page.waitForTimeout(300)
const rr3 = await call(page, 'orders_read_rows', { start: 0, count: 3, columns: ['code', 'status', 'qty', 'memo'] })
console.log('read after fail', short(rr3.out.rows))
console.log('server after fail', JSON.stringify(await page.evaluate(() => [1, 2].map((id) => { const o = window.__app.serverOrder(id); return [o.qty, o.memo] }))))
const bar = await page.evaluate(() => document.querySelector('.ssg-root')?.innerText.match(/変更の保存に失敗[^\n]*/)?.[0] ?? null)
console.log('error bar', bar, 'writeErrors', short(await page.evaluate(() => window.__app.writeErrors)))
await page.screenshot({ path: `/tmp/dogfood/D4-shots/s9-fail-${refetch}.png` })
// 書けない・見せない・候補に無い・負の数・読み込んでいない行・無い行
const mix = await call(page, 'orders_set_cells', { edits: [
  { rowKey: 1, column: 'code', value: 'X' },
  { rowKey: 1, column: 'cost', value: '1' },
  { rowKey: 1, column: 'status', value: '保留' },
  { rowKey: 1, column: 'qty', value: '-5' },
  { rowKey: 1, column: 'qty', value: '1.5' },
  { rowKey: 60000, column: 'memo', value: '読み込んでいない行' },
  { rowKey: 999999, column: 'memo', value: '無い行' },
  { rowKey: 3, column: 'memo', value: 'AI が書いた' },
] })
console.log('set_cells mix →', short(mix.out, 2500))
// undo は?
const undoable = await page.evaluate(() => { const h = window.__app.grid(); return { canUndo: typeof h.canUndo === 'function' ? h.canUndo() : 'n/a' } })
console.log('canUndo', JSON.stringify(undoable))
// revert / read_changes / set_page
for (const [n, i] of [['orders_revert_changes', { rowKeys: null }], ['orders_read_changes', { start: 0, count: 10 }], ['orders_set_page', { page: 1, pageSize: null }], ['orders_set_page', { page: null, pageSize: 20 }]]) {
  const r = await call(page, n, i)
  console.log(n, JSON.stringify(i), '→', short(r.out))
}
console.log('console', short(consoleMessages.filter((m) => !m.text.includes('getPageInfo') && !m.text.includes('getGroupRows')), 3000))
await browser.close()