// 絞り込み・並べ替えの間の add_rows / delete_rows / insertRows
const { open, show } = require('./lib.cjs')
const q = process.argv[2] ?? ''
;(async () => {
  const t = await open(q, { policy: 'yes' })
  const { run, grid } = t
  // 絞り込み: 分類 = ボルト
  show('set_view', await run('parts_set_view', { mode: 'replace', filters: [{ column: 'category', op: 'in', value: null, to: null, values: ['ボルト'], join: null, second: null }], sort: [{ column: 'qty', direction: 'desc' }], search: null, hide: null, show: null }))
  const v = await run('parts_get_view', {})
  show('view', { view: v.view, rowCounts: v.rowCounts })
  const first = await run('parts_read_rows', { start: 0, count: 3, columns: ['name', 'category', 'qty'] })
  show('first rows', first.rows)
  // 絞り込みに合わない行を足す
  let r = await run('parts_add_rows', { rows: [{ cells: [{ column: 'name', value: '隠れる行' }, { column: 'category', value: 'ナット' }] }, { cells: [{ column: 'name', value: '見える行' }, { column: 'category', value: 'ボルト' }, { column: 'qty', value: 9999 }] }], before: null, after: first.rows[1].key })
  show('add hidden', r)
  show('active', await grid((g) => { const c = g.getActiveCell(); return c && { key: g.getRowKey(c.row), row: c.row, col: c.col } }))
  show('screen', (await t.screenRows()).slice(0, 5).map((x) => `${x.key} ${x.name} ${x.added ? '+' : ''}`))
  // 隠れた行の前に足す → notShown
  show('after hidden row', await run('parts_add_rows', { rows: [{ cells: [] }], before: null, after: r.rowKeys[0] }))
  // 絞り込みで外れた行を消す
  show('delete filtered-out', await run('parts_delete_rows', { rowKeys: ['P-0002', r.rowKeys[0]] }))
  // 見えている行で原価が空の行・値がある行
  const rows = await run('parts_read_rows', { start: 0, count: 10, columns: null })
  show('visible rows (keys)', rows.rows.map((x) => x.key))
  const keys = rows.rows.slice(2, 6).map((x) => x.key)
  const costs = await grid((g, ks, app) => app.rows().filter((x) => ks.includes(x.id)).map((x) => [x.id, x.cost]), keys)
  show('costs', costs)
  r = await run('parts_delete_rows', { rowKeys: keys })
  show('delete visible', r)
  show('confirm', (await t.appLog()).filter((e) => e.type === 'confirm:open').slice(-1).map((e) => e.value))
  show('active after delete', await grid((g) => { const c = g.getActiveCell(); return c && { key: g.getRowKey(c.row), row: c.row, col: c.col } }))
  show('changes', await grid((g) => { const c = g.getChanges(); return { added: c.added?.map((x) => x.rowKey), removed: c.removed?.map((x) => x.rowKey), addedCount: c.addedCount, removedCount: c.removedCount } }))
  // 元に戻す
  await t.page.locator('.ssg-body-row[data-row-key] [data-ssg-col-key="name"]').first().click()
  await t.page.keyboard.press('Control+z')
  await t.frames()
  show('after undo', { count: await grid((g, a, app) => app.rowCount()), changes: await grid((g) => { const c = g.getChanges(); return { added: c.addedCount, removed: c.removedCount } }), screen: (await t.screenRows()).slice(0, 8).map((x) => x.key) })
  show('warnings', t.warnings())
  await t.browser.close()
})()