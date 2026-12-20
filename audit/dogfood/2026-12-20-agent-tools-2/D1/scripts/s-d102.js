// D1-02 の再現: 詳細フィルターがあるときに set_view(refine)の件数と続く道具が古い(本番のビルド + CPU 4 倍遅くで起きやすい)。
const t = window.agentTools
const base = { sort: null, search: null, hide: [], show: [], pin: null, order: null }
await t.execute('orders_set_view', { ...base, mode: 'replace', filters: [{ column: 'region', op: 'in', value: null, values: ['東京'], to: null, join: null }] })
const a = await t.execute('orders_set_advanced_filter', { filter: { join: 'or', items: [ { column: 'qty', op: 'greaterThanOrEqual', value: '10', to: null, values: null }, { column: 'unitPrice', op: 'greaterThanOrEqual', value: '5000', to: null, values: null } ] } })
const p = await t.execute('orders_set_page', { page: 3, pageSize: null })
const b = await t.execute('orders_set_view', { ...base, mode: 'refine', filters: [{ column: 'qty', op: '>=', value: '25', values: null, to: null, join: null }] })
const g = await t.execute('orders_get_view', {})
const r = await t.execute('orders_read_rows', { start: 0, count: 3, columns: ['qty'] })
await new Promise(res => setTimeout(res, 800))
const rows = window.getRows()
const expected = rows.filter(x => x.region === '東京' && x.qty >= 25 && (x.qty >= 10 || x.unitPrice >= 5000)).length
return { page: p.page?.page, adv: a.rowCounts.shown, setView: b.rowCounts.shown, getView: g.rowCounts.shown, readRows: r.rowCounts.shown, readQty: r.rows.map(x => x.cells[0]), expected, final: window.grid.getRowCounts().shown }