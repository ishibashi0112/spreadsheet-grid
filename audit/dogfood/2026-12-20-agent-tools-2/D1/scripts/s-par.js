// D1-01 の再現: set_view と read_rows / get_view を同じ瞬間に並べて呼ぶ(lib.js を先に評価してページで実行)。
const t = window.agentTools
await reset()
await new Promise(r => setTimeout(r, 300))
const t0 = performance.now()
const times = {}
const a = t.execute('orders_set_view', { mode: 'replace', filters: [{ column: 'qty', op: '>=', value: '29', values: null, to: null, join: null }], sort: null, search: null, hide: [], show: [], pin: null, order: null }).then(x => { times.setView = Math.round(performance.now() - t0); return x })
const b = t.execute('orders_read_rows', { start: 0, count: 5, columns: ['qty'] }).then(x => { times.readRows = Math.round(performance.now() - t0); return x })
const c = t.execute('orders_get_view', {}).then(x => { times.getView = Math.round(performance.now() - t0); return x })
const [ra, rb, rc] = await Promise.all([a, b, c])
const expected = window.getRows().filter(r => r.qty >= 29).length
return { expected, times, setView: ra.rowCounts.shown, readRows: rb.rowCounts.shown, readQty: rb.rows.map(r => r.cells[0]), getView: rc.rowCounts.shown, getViewFilters: rc.view.filters.length }