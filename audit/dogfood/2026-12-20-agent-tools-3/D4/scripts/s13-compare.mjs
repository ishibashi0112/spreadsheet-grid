// /lazy と全部入りで同じ道具の呼び出しの答えを比べる(?strict=0 で早い呼び出しの差を除く)
import { open, waitHandle, call, short } from './lib.mjs'
const query = process.argv[2] ?? '?strict=0'
const steps = [
  ['items_get_view', {}],
  ['items_read_rows', { start: 0, count: 6, columns: null }],
  ['items_add_rows', { rows: [{ cells: [{ column: 'name', value: '比べる' }, { column: 'qty', value: '３' }] }, { cells: [{ column: 'status', value: '無い' }] }], before: 4, after: null }],
  ['items_set_notes', { notes: [{ rowKey: 4, column: 'name', text: '比べるメモ' }, { rowKey: 3, column: 'qty', text: 'ro' }, { rowKey: 2, column: 'cost', text: 'h' }] }],
  ['items_delete_rows', { rowKeys: [1, 2, 5, 999] }],
  ['items_read_rows', { start: 0, count: 8, columns: null }],
  ['items_read_changes', { start: null, count: null }],
  ['items_set_view', { mode: 'replace', filters: [{ column: 'name', op: 'contains', value: 'みかん', to: null, values: null }], sort: null, search: null, hide: null, show: null }],
  ['items_add_rows', { rows: [{ cells: [{ column: 'name', value: 'ばなな' }] }], before: null, after: null }],
  ['items_get_view', {}],
]
const results = {}
for (const path of ['/' + query, '/full.html' + query]) {
  const { browser, page, consoleMessages } = await open(path)
  await waitHandle(page)
  await page.waitForTimeout(800)
  const outs = []
  for (const [name, input] of steps) outs.push((await call(page, name, input)).out)
  outs.push(await page.evaluate(() => ({ rowsChanges: window.__app.rowsChanges.length, notesChanges: window.__app.notesChanges.length, createRow: window.__app.createRowCalls(), active: window.grid.getActiveCell() })))
  results[path] = { outs, consoleMessages }
  await browser.close()
}
const [a, b] = Object.values(results)
let diffs = 0
for (let i = 0; i < a.outs.length; i += 1) {
  const sa = JSON.stringify(a.outs[i])
  const sb = JSON.stringify(b.outs[i])
  if (sa !== sb) {
    diffs += 1
    console.log('DIFF step', i, steps[i]?.[0] ?? 'state')
    console.log('  lazy', short(a.outs[i], 1500))
    console.log('  full', short(b.outs[i], 1500))
  }
}
console.log('steps', a.outs.length, 'diffs', diffs)
console.log('sample', short(a.outs[4], 1500))
console.log('sample', short(a.outs[6], 1500))
console.log('sample', short(a.outs[8], 800))
console.log('console', short(a.consoleMessages, 1000), short(b.consoleMessages, 1000))