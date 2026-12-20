// /lazy で道具ごとに開発時の警告が出るか
import { open, waitHandle, call, short } from './lib.mjs'
const path = process.argv[2] ?? '/'
const { browser, page, consoleMessages } = await open(path)
await waitHandle(page)
await page.waitForTimeout(1200)
const before = consoleMessages.length
console.log('after load console:', short(consoleMessages))
const calls = [
  ['orders_get_view', {}],
  ['orders_get_view', {}],
  ['orders_set_page', { page: 2, pageSize: null }],
  ['orders_open_rows', { target: 'treeRows', open: true, keys: null, column: null }],
  ['orders_open_rows', { target: 'groups', open: true, keys: null, column: null }],
  ['orders_open_rows', { target: 'detailRows', open: false, keys: null, column: null }],
  ['orders_open_rows', { target: 'columnGroups', open: true, keys: null, column: null }],
  ['orders_read_changes', { start: 0, count: 10 }],
  ['orders_revert_changes', { rowKeys: null }],
  ['orders_read_rows', { start: 0, count: 3, columns: null }],
  ['orders_read_selection', {}],
  ['orders_go_to_row', { rowKey: null, index: 10, column: null }],
  ['orders_select_rows', { action: 'all', keys: null }],
  ['orders_select_rows', { action: 'none', keys: null }],
]
let seen = before
for (const [name, input] of calls) {
  const r = await call(page, name, input)
  await page.waitForTimeout(200)
  const fresh = consoleMessages.slice(seen)
  seen = consoleMessages.length
  console.log(`${name} ${JSON.stringify(input)} → ${r.ms}ms ${short(r.out, 400)}`)
  for (const m of fresh) console.log('   ⚠', m.type, m.text.split('\n')[0].slice(0, 220))
}
await browser.close()