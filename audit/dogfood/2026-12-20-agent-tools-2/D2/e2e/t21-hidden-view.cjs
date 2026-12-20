// 見せない列: set_view / set_advanced_filter / 人の絞り込みと並べ替え / 固定
const { open, show } = require('./lib.cjs')
const settle = (t) => t.page.waitForTimeout(400)
;(async () => {
  const t = await open()
  const base = { mode: 'replace', sort: null, search: null, hide: null, show: null }
  show('filter on secret', await t.run('bom_set_view', { ...base, filters: [{ column: 'secret', op: '>', value: '7000100', values: null, to: null, join: null }] }))
  show('sort by secret', await t.run('bom_set_view', { ...base, filters: [], sort: [{ column: 'secret', direction: 'desc' }] }))
  show('search', await t.run('bom_set_view', { ...base, filters: [], search: '7000052' }))
  show('hide secret', await t.run('bom_set_view', { ...base, filters: [], hide: ['secret'] }))
  show('advanced filter on secret', await t.run('bom_set_advanced_filter', { filter: { join: 'and', items: [{ column: 'secret', op: 'greaterThan', value: '1', to: null, values: null }] } }))
  // 人が見せない列で絞り込む・並べる
  await t.run('bom_set_view', { ...base, filters: [{ column: 'qty', op: '>', value: '5', values: null, to: null, join: null }] })
  const st = await t.grid((g) => g.getState().filters)
  show('state filter shape', st)
  const qtyFilter = st.columnFilters.qty
  await t.grid((g, f) => g.applyState({ filters: { columnFilters: { secret: { ...f, ...(f.min !== undefined ? { min: 7000500 } : {}) } } }, sort: [{ columnKey: 'secret', direction: 'desc' }] }), qtyFilter)
  await settle(t)
  const gv = await t.run('bom_get_view', {})
  show('get_view with human secret filter+sort', { filters: gv.view.filters, sort: gv.view.sort, otherConditions: gv.otherConditions, rowCounts: gv.rowCounts })
  show('state', await t.grid((g) => ({ filters: g.getState().filters, sort: g.getState().sort })))
  // AI が refine で別の条件を足しても人の条件は残るか / replace で消えるか
  show('refine add qty filter', await t.run('bom_set_view', { ...base, mode: 'refine', filters: [{ column: 'qty', op: '>', value: '5', values: null, to: null, join: null }] }))
  show('state after refine', await t.grid((g) => ({ filters: Object.keys(g.getState().filters.columnFilters), sort: g.getState().sort })))
  show('replace', await t.run('bom_set_view', { ...base, filters: [], sort: [{ column: 'qty', direction: 'asc' }] }))
  show('state after replace', await t.grid((g) => ({ filters: Object.keys(g.getState().filters.columnFilters), sort: g.getState().sort })))
  // 人が見せない列を右に固定
  await t.grid((g) => g.applyState({ filters: { columnFilters: {} }, sort: [] }))
  const cols = await t.grid((g) => g.getState().columns)
  show('state.columns sample', cols?.slice?.(0, 2))
  await t.browser.close()
})()