import { scenes } from './scn.mjs';
const CALLS = ['undo', 'redo', 'applyRowsMod', 'applyRowsDel', 'setCellValues', 'insertRows', 'deleteRows', 'sort', 'filterCat', 'clearSelection', 'selectCell', 'startEditing', 'stopRowEdit', 'commitNewRow', 'moveRow', 'revertAll', 'markSaved', 'setPage', 'clearHistory', 'stateRoundTrip', 'throw'];
const ON = ['rows', 'active', 'state', 'changes', 'columns', 'rowSel'];
const IDX = { rows: 0, active: 2 / 7, state: 3 / 7, changes: 4 / 7, columns: 5 / 7, rowSel: 6 / 7 };
const only = (process.argv[3] ?? '').split(',').filter(Boolean);
const list = [];
for (const editRow of [false, true]) for (const on of ON) for (const call of CALLS) {
  if (only.length && !only.includes(on)) continue;
  if (editRow && !['rows', 'active', 'state'].includes(on)) continue;
  list.push([`${editRow ? '行編集' : 'セル'} ${on} の中で ${call}`, { rows: 12, tc: 'rows', newRow: true, rowSel: true, pagination: 5, editRow, columnGroups: true }, async (h) => {
    await h.click(2, 'name'); await h.evs();
    await h.ev(([a, b]) => window.__v3.external('reenter', a, b), [IDX[on] + 0.01, (CALLS.indexOf(call) + 0.5) / CALLS.length]);
    if (on === 'columns') await h.ev(() => { const g = window.__v3.grid(); window.__v3.host.grid(); g.setColumnGroupOpen('g1', false); });
    if (on === 'rowSel') await h.ev(() => window.__v3.grid().selectAllRows());
    await h.k.type('q'); await h.k.press('Enter'); if (editRow) await h.ev(() => window.__v3.grid().stopRowEdit()); await h.wait(100);
    const ev = (await h.evs()).map((e) => (e.type === 'rows' ? `rows${JSON.stringify([e.cells, e.added, e.removed])}` : e.type === 'active' ? '' : e.type === 'reenter' ? `【${e.call}】` : e.type === 'changes' ? 'ch' : '')).filter(Boolean).join(' ');
    const s = await h.snap();
    // 生きているか
    await h.k.press('Escape'); await h.k.press('Escape'); await h.ev(() => { const g = window.__v3.grid(); g.stopRowEdit({ cancel: true }); g.applyState({ sort: [], filters: { globalText: '', columnFilters: {} } }); g.setPage(1); }); await h.wait(60);
    await h.click(8, 'name').catch(() => {}); await h.k.type('ok'); await h.k.press('Enter'); if (editRow) await h.ev(() => window.__v3.grid().stopRowEdit()); await h.wait(60);
    const alive = (await h.row(8))?.name;
    const n = await h.ev(() => { const g = window.__v3.grid(); let i = 0; while (g.canUndo() && i < 20) { g.undo(); i += 1; } return i; }); await h.wait(80);
    const base = await h.ev(() => { const r = window.__v3.rows(); return r.length === 12 && r.every((x, i) => x.id === i + 1 && x.name === `名前${i + 1}`) ? '元どおり' : r.map((x) => `${x.id}:${x.name}`).join(' ').slice(0, 200); });
    return `${ev} | ${s.edit ?? ''} act ${s.active} | 生 ${alive} | 戻す×${n} ${base}`;
  }]);
}
await scenes(list);