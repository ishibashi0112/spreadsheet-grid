// ページで評価する小道具(T = いつも最新の window.agentTools、sv = set_view、f = 条件、reset、later)。
Object.defineProperty(window, 'T', { configurable: true, get: () => window.agentTools })
window.sv = (o) => window.agentTools.execute('orders_set_view', Object.assign({ mode: 'refine', filters: [], sort: null, search: null, hide: [], show: [], pin: null, order: null }, o))
window.f = (column, op, value = null, extra = {}) => Object.assign({ column, op, value, values: null, to: null, join: null }, extra)
window.reset = async () => {
  await window.agentTools.execute('orders_set_advanced_filter', { filter: null })
  await window.sv({ mode: 'replace', sort: [] })
}
window.later = async (ms = 400) => { await new Promise(r => setTimeout(r, ms)); return window.grid.getRowCounts() }
return 'ok'