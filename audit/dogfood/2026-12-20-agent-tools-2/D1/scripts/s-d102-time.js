// D1-02 の計測: set_view が返った時刻と、件数が正しくなった時刻。
const t = window.agentTools
const base = { sort: null, search: null, hide: [], show: [], pin: null, order: null }
await t.execute('orders_set_view', { ...base, mode: 'replace', filters: [{ column: 'region', op: 'in', value: null, values: ['東京'], to: null, join: null }] })
await t.execute('orders_set_advanced_filter', { filter: { join: 'or', items: [ { column: 'qty', op: 'greaterThanOrEqual', value: '10', to: null, values: null }, { column: 'unitPrice', op: 'greaterThanOrEqual', value: '5000', to: null, values: null } ] } })
const t0 = performance.now()
const b = await t.execute('orders_set_view', { ...base, mode: 'refine', filters: [{ column: 'qty', op: '>=', value: '25', values: null, to: null, join: null }] })
const t1 = performance.now()
while (window.grid.getRowCounts().shown !== 51 && performance.now() - t0 < 5000) await new Promise(r => setTimeout(r, 5))
return { setView: b.rowCounts.shown, setViewMs: Math.round(t1 - t0), correctAtMs: Math.round(performance.now() - t0) }