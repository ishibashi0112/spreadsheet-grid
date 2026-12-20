// ページで評価する小道具(X = 道具を呼ぶ、mark / ev = 出来事の記録、later = 待つ)。
window.X = (name, input, opts) => window.agentTools.execute('po_' + name, input, opts)
window.mark = () => { window.appEvents = []; window.toolLog = []; window.confirmLog = [] }
window.ev = (type) => (window.appEvents || []).filter((e) => !type || e.type === type).map((e) => e.detail)
window.later = (ms = 300) => new Promise((r) => setTimeout(r, ms))
window.rowOf = (id) => window.getRows().find((r) => r.id === id)
window.idxOf = (id) => window.getRows().findIndex((r) => r.id === id)
window.active = () => window.grid.getState ? null : null
window.notesOf = (id) => window.getNotes().filter((n) => n.rowKey === id)
window.sv = (o) => window.agentTools.execute('po_set_view', Object.assign({ mode: 'refine', filters: [], sort: null, search: null, hide: [], show: [] }, o))
window.f = (column, op, value = null, extra = {}) => Object.assign({ column, op, value, values: null, to: null, join: null }, extra)
return 'ok'