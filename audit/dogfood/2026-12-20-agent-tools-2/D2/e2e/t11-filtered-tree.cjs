// 絞り込み中の treeRows: get_view / read_rows の open と画面を比べる。開閉は絞り込みごとに持つ
const { open, show } = require('./lib.cjs')
const settle = (t) => t.page.waitForTimeout(450)
;(async () => {
  const t = await open()
  // 絞り込みなしで P1-1 を開いておく
  await t.run('bom_open_rows', { target: 'treeRows', open: true, keys: ['P1-1'], column: null })
  const sv = await t.run('bom_set_view', {
    mode: 'replace',
    filters: [{ column: 'name', op: 'contains', value: 'モーター', values: null, to: null, join: null }],
    sort: null, search: null, hide: null, show: null,
  })
  show('set_view filter', sv)
  const gv = await t.run('bom_get_view', {})
  show('get_view while filtered', { filters: gv.view.filters, treeRows: gv.view.treeRows, rowCounts: gv.rowCounts })
  await settle(t)
  const scr = await t.screenRows()
  show('screen while filtered', scr.map((s) => `${s.key}:${s.expanded}:${s.name}`))
  const rr = await t.run('bom_read_rows', { start: 0, count: 50, columns: ['name'] })
  show('read_rows while filtered', { more: rr.more, rows: rr.rows.map((r) => `${r.key}:${r.tree.open}:${r.tree.children}:${r.cells[0]}`) })
  // 画面と read_rows の open を比べる
  const byKey = new Map(rr.rows.map((r) => [r.key, r]))
  show('open mismatch', scr.filter((s) => {
    const a = byKey.get(s.key)
    if (!a) return true
    const so = s.expanded === null ? undefined : s.expanded === 'true'
    return a.tree.open !== so
  }).map((s) => [s.key, s.expanded, byKey.get(s.key)?.tree]))
  // 絞り込み中にキーで閉じる・開く
  let r = await t.run('bom_open_rows', { target: 'treeRows', open: false, keys: ['P1'], column: null })
  show('close P1 while filtered', r)
  await settle(t)
  show('screen', (await t.screenRows()).slice(0, 6).map((s) => `${s.key}:${s.expanded}`))
  show('read_rows P1 open?', (await t.run('bom_read_rows', { start: 0, count: 1, columns: ['name'] })).rows[0].tree)
  r = await t.run('bom_open_rows', { target: 'treeRows', open: true, keys: null, column: null })
  show('open all while filtered', r)
  await settle(t)
  show('screen after open all', (await t.screenRows()).slice(0, 8).map((s) => `${s.key}:${s.expanded}`))
  r = await t.run('bom_open_rows', { target: 'treeRows', open: false, keys: null, column: null })
  show('close all while filtered', r)
  await settle(t)
  show('screen after close all', (await t.screenRows()).map((s) => `${s.key}:${s.expanded}`))
  show('get_view', (await t.run('bom_get_view', {})).view.treeRows)
  // 絞り込みを外す → 絞り込みなしの開閉(P1-1 を開いていた)に戻るか
  const sv2 = await t.run('bom_set_view', { mode: 'replace', filters: [], sort: null, search: null, hide: null, show: null })
  show('clear filter', sv2)
  await settle(t)
  show('get_view after clear', (await t.run('bom_get_view', {})).view.treeRows)
  show('screen after clear', (await t.screenRows()).slice(0, 8).map((s) => `${s.key}:${s.expanded}`))
  // もう一度同じ絞り込み → 絞り込み中の開閉(すべて閉じた)が残っているか
  await t.run('bom_set_view', { mode: 'replace', filters: [{ column: 'name', op: 'contains', value: 'モーター', values: null, to: null, join: null }], sort: null, search: null, hide: null, show: null })
  await settle(t)
  show('screen after same filter again', (await t.screenRows()).map((s) => `${s.key}:${s.expanded}`))
  show('warnings', t.warnings().map((w) => w.text.slice(0, 160)))
  await t.page.screenshot({ path: '/tmp/dogfood/shots/d2-filtered.png' })
  await t.browser.close()
})()