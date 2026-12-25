const TXT = ['甲', 'NG', '12', '設計', '2026-07-08', '99', '', ' ', '1e3', '工程3']
const K = ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Tab', 'Shift+Tab', 'Enter', 'Home', 'End', 'Control+Home', 'Control+End', 'PageDown', 'PageUp', 'Shift+ArrowDown', 'Shift+ArrowRight', 'Control+ArrowDown', 'Escape', 'F2', 'Control+a', 'Shift+Space', 'Control+Space']
const COLS = ['code', 'name', 'dept', 'owner', 'tags', 'start', 'at', 'hours', 'cost', 'done', 'memo']
exports.K = K
// 乱数で決めた操作の一覧(値だけ。どのページにも同じものを流せる)
exports.plan = (r, cells, ids, { ext = true, sw } = {}) => {
  const cell = () => (cells.length ? r.pick(cells) : null); const c = cell(); const id = r.pick(ids) ?? 1, col = r.pick(COLS), t = r.pick(TXT)
  const p = [
    [6, 'click', { c, mod: r.pick([null, null, null, 'Shift', 'Control']) }], [6, 'type', { c, t, end: r.pick(['Enter', 'Tab', 'Escape', 'blur', 'click', 'none']), c2: cell() }], [4, 'dbl', { c, t, end: r.pick(['Enter', 'Tab', 'Escape', 'blur', 'none']) }],
    [6, 'key', { k: Array.from({ length: r.i(1, 4) }, () => r.pick(K)) }], [4, 'undo', { n: r.i(1, 3) }], [3, 'redo', { n: r.i(1, 2) }], [2, 'del', { c }], [3, 'copy', { c, c2: cell(), to: cell(), cut: r() < 0.3 }], [2, 'keyd', { c, k: r.pick(['Control+d', 'Control+r', 'Control+;']), c2: cell() }],
    [3, 'wheel', { dx: r.pick([0, 0, 200, -300]), dy: r.pick([0, 120, -120, 700, -700]) }],
    [3, 'filter', { col, t, kind: r.pick(['text', 'clear', 'global', 'clearAll']) }], [3, 'sort', { col, dir: r.pick(['asc', 'desc', null]) }],
    [2, 'detail', { id, on: r() < 0.7 }], [2, 'tree', { id, how: r.pick(['open', 'close', 'all', 'none', 'reveal']) }], [2, 'groupc', { i: r.i(0, 5), how: r.pick(['c', 'e', 'all', 'none']) }], [2, 'cg', { g: r.pick(['g1', 'g2']), on: r() < 0.5 }], [2, 'page', { n: r.i(-2, 9), size: r() < 0.2 ? r.pick([7, 20]) : null }],
    [2, 'move', { id, to: r.i(0, 45) }], [2, 'insert', { id, n: r.i(1, 2) }], [2, 'deleteRows', { ids: [id, r.pick(ids)] }], [2, 'setCells', { id, col: r.pick(['name', 'hours', 'memo']), v: r.pick(['甲', 7, null, '乙']) }],
    [2, 'revert', { ids: r() < 0.5 ? [id] : null }], [2, 'saved', {}], [2, 'newrow', { t }], [2, 'find', { t: r.pick(['工程1', 'メモ', '設計']), rep: r.pick([null, '工', 'X']) }], [1, 'menu', { c, i: r.i(0, 14) }], [1, 'note', { c, t }], [1, 'nextChange', { d: r() < 0.5 }], [1, 'pin', { col, to: r.pick(['left', 'right', null]) }], [1, 'colorder', { col, to: r.i(0, 10) }], [1, 'rowsel', { id }], [1, 'rowedit', {}],
    ...(ext ? [[2, 'ext', { how: r.pick(['ins', 'del', 'val', 'rev', 'empty', 'back']), id }]] : []),
    ...(sw ? [[14, 'sw', (() => { const k = r.pick(Object.keys(sw)); return { k, v: r() < 0.55 ? sw[k] : null } })()]] : []),
  ]
  const tot = p.reduce((a, x) => a + x[0], 0); let u = r() * tot; for (const x of p) { u -= x[0]; if (u < 0) return x.slice(1) } return p[0].slice(1)
}
const at = async (h, c, o) => { if (!c) return false; const p = await h.ev((c) => { const e = P.cells().find((x) => x.k === c.k && x.c === c.c); return e ?? null }, c); if (!p) return false; const m = o?.mod; if (m) await h.page.keyboard.down(m); await h.page.mouse[o?.dbl ? 'dblclick' : 'click'](p.x, p.y, o?.btn ? { button: o.btn } : {}); if (m) await h.page.keyboard.up(m); return true }
const press = async (h, ...ks) => { for (const k of ks) await h.page.keyboard.press(k) }
const end = async (h, e, c2) => { if (e === 'blur') await h.page.locator('#out').click(); else if (e === 'click') await at(h, c2); else if (e !== 'none') await press(h, e) }
exports.run = async (h, name, a) => {
  const { page, ev } = h, kb = page.keyboard
  switch (name) {
    case 'sw': return ev((a) => { T.setS((s) => ({ ...s, [a.k]: a.v ?? undefined })) }, a)
    case 'click': return at(h, a.c, { mod: a.mod })
    case 'type': if (!(await at(h, a.c))) return; if (a.t) await kb.type(a.t); return end(h, a.end, a.c2)
    case 'dbl': if (!(await at(h, a.c, { dbl: true }))) return; await press(h, 'Control+a'); await kb.type(a.t); return end(h, a.end)
    case 'key': return press(h, ...a.k)
    case 'undo': for (let i = 0; i < a.n; i++) await ev(() => { T.grid.undo(); T.flush() }); return
    case 'redo': for (let i = 0; i < a.n; i++) await ev(() => { T.grid.redo(); T.flush() }); return
    case 'del': if (await at(h, a.c)) await press(h, 'Delete'); return
    case 'copy': if (!(await at(h, a.c))) return; await at(h, a.c2, { mod: 'Shift' }); await press(h, a.cut ? 'Control+x' : 'Control+c'); await h.wait(30); if (await at(h, a.to)) await press(h, 'Control+v'); return h.wait(60)
    case 'keyd': if (!(await at(h, a.c))) return; await at(h, a.c2, { mod: 'Shift' }); return press(h, a.k)
    case 'wheel': await page.mouse.move(500, 300); await page.mouse.wheel(a.dx, a.dy); return h.wait(50)
    case 'filter': return ev((a) => { const cf = { ...T.grid.getState().filters.columnFilters }; if (a.kind === 'clearAll') T.grid.applyState({ filters: { globalText: '', columnFilters: {} } }); else if (a.kind === 'global') T.grid.applyState({ filters: { globalText: a.t.trim() } }); else { const k = a.col === 'memo' ? 'memo' : a.col === 'code' ? 'code' : 'name'; if (a.kind === 'clear') delete cf[k]; else cf[k] = { kind: 'text', value: k === 'memo' ? 'メモ' : k === 'code' ? 'K-00' : '1' }; T.grid.applyState({ filters: { columnFilters: cf } }) } }, a)
    case 'sort': return ev((a) => T.grid.applyState({ sort: a.dir ? [{ columnKey: a.col, direction: a.dir }] : [] }), a)
    case 'detail': return ev((a) => T.grid.setDetailRowExpanded(a.id, a.on), a)
    case 'tree': return ev((a) => { const g = T.grid; a.how === 'all' ? g.expandAllTreeRows() : a.how === 'none' ? g.collapseAllTreeRows() : a.how === 'reveal' ? g.revealRow(a.id) : g.setTreeRowOpen(a.id, a.how === 'open') }, a)
    case 'groupc': return ev((a) => { const g = T.grid; if (a.how === 'all') g.expandAllGroups(); else if (a.how === 'none') g.collapseAllGroups(); else { const x = g.getGroupRows()[a.i]; if (x) g.setGroupCollapsed(x.groupKey ?? x.key, a.how === 'c') } }, a)
    case 'cg': return ev((a) => { if (T.S().colGroups) T.grid.setColumnGroupOpen(a.g, a.on) }, a)
    case 'page': return ev((a) => { if (a.size) T.grid.setPageSize(a.size); else T.grid.setPage(a.n) }, a)
    case 'move': return ev((a) => T.grid.moveRow(a.id, a.to), a)
    case 'insert': return ev((a) => T.grid.insertRows(Array.from({ length: a.n }, () => ({ ...T.makeRow(5000 + (T.seq = (T.seq ?? 0) + 1)), parent: null })), { after: a.id }), a)
    case 'deleteRows': return ev((a) => T.grid.deleteRows(a.ids), a)
    case 'setCells': return ev((a) => T.grid.setCellValues([{ rowKey: a.id, columnKey: a.col, value: a.v }]), a)
    case 'revert': return ev((a) => { const s = T.S(); if (s.track || s.diff) T.grid.revertChanges(a.ids ?? undefined) }, a)
    case 'saved': return ev(() => { if (T.S().track) T.grid.markChangesSaved() })
    case 'newrow': if (await ev(() => T.grid.focusNewRow())) { await h.wait(60); if (a.t.trim()) await kb.type(a.t); await press(h, 'Enter') } return
    case 'find': if (!(await ev(() => T.S().find))) return; await ev((a) => { T.grid.openFind({ query: a.t, replace: !!a.rep }) }, a); await h.wait(400); await ev(() => T.grid.findNext()); if (a.rep) { await ev((a) => T.grid.replaceNext(a.rep), a); await h.wait(60); if (a.rep === 'X') await ev((a) => T.grid.replaceAll(a.rep), a) } return ev(() => T.grid.closeFind())
    case 'menu': if (!(await ev(() => T.S().ctxMenu))) return; if (!(await at(h, a.c, { btn: 'right' }))) return; await h.wait(60); { const it = page.locator('[role=menu] [role=menuitem]:not([disabled]):not([aria-disabled=true])'); const n = await it.count(); if (n) await it.nth(a.i % n).click({ timeout: 1500 }).catch(() => {}) } await h.wait(80); return press(h, 'Escape')
    case 'note': if (!(await ev(() => T.S().notes)) || !(await at(h, a.c))) return; await press(h, 'Shift+F2'); await h.wait(80); await kb.type('n' + a.t); return page.locator('#out').click()
    case 'nextChange': return ev((a) => { const s = T.S(); if (s.diff) a.d ? T.grid.goToNextChange() : T.grid.goToPrevChange() }, a)
    case 'pin': return ev((a) => { const c = T.grid.getState().columns; T.grid.applyState({ columns: c.map((x) => (x.key === a.col ? { ...x, pinned: a.to ?? undefined } : x)) }) }, a)
    case 'colorder': return ev((a) => { const c = [...T.grid.getState().columns]; const i = c.findIndex((x) => x.key === a.col); if (i < 0) return; const [m] = c.splice(i, 1); c.splice(a.to, 0, m); T.grid.applyState({ columns: c }) }, a)
    case 'rowsel': return ev((a) => { if (T.S().rowSel) { const m = T.grid.getRowSelection(); T.grid.setRowSelection(m.type === 'include' ? { type: 'include', rowKeys: [...m.rowKeys, a.id] } : m) } }, a)
    case 'rowedit': return ev(() => T.grid.stopRowEdit({ cancel: true }))
    case 'ext': return ev((a) => { const f = { ins: (r) => [{ ...T.makeRow(7000 + (T.seq = (T.seq ?? 0) + 1)), parent: null }, ...r], del: (r) => r.filter((x) => x.id !== a.id), val: (r) => r.map((x) => (x.id === a.id ? { ...x, name: '外' + (T.seq = (T.seq ?? 0) + 1), hours: 3 } : x)), rev: (r) => [...r].reverse(), empty: () => [], back: () => T.makeRows(40) }[a.how]; T.setRows(f) }, a)
  }
}