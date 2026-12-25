export function rng(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function makeCfg(seed) {
  const r = rng(seed * 7919 + 13);
  const pick = (l) => l[Math.floor(r() * l.length)];
  const c = {};
  c.model = pick(['flat', 'flat', 'flat', 'group', 'tree', 'label']);
  const opt = (k, p, v = true) => { if (r() < p) c[k] = typeof v === 'function' ? v() : v; };
  opt('pinLeft', 0.4); opt('pinRight', 0.3); opt('rowSel', 0.35, () => pick([true, 'single']));
  opt('fill', 0.35); opt('newRow', 0.3); opt('editRow', 0.25); if (c.editRow) opt('validateRow', 0.5);
  opt('tc', 0.6, () => pick([true, 'rows', 'rows', 'base']));
  if (c.tc === 'base') c.tcOpts = pick([{}, { showRemoved: true }, { changedOnly: true }, { showRemoved: true, changedOnly: true, showOriginal: true }]);
  opt('pagination', 0.25, () => pick([5, 7, 10])); opt('total', 0.25); opt('pinnedRows', 0.2); opt('detail', 0.2);
  opt('rowDrag', 0.3, () => pick(['ghost', 'live'])); opt('colDragLive', 0.3); opt('rowHeights', 0.2); opt('autoHeight', 0.15); opt('wrap', 0.15);
  opt('columnGroups', 0.25); opt('follow', 0.25); opt('headerFilters', 0.25, () => pick([1, 2])); opt('advFilter', 0.15);
  opt('find', 0.35); opt('notes', 0.3); opt('ime', 0.15); opt('rich', 0.2); opt('deco', 0.15); opt('hl', 0.15); opt('cross', 0.1);
  opt('span', 0.25); opt('colSpan', 0.2); opt('reject', 0.25); opt('canEdit', 0.2); opt('selectSearch', 0.3); opt('sticky', 0.5); opt('cf', 0.15);
  opt('enterMove', 0.15, () => pick(['none', 'right', 'up'])); opt('strict', 0.2);
  opt('motion', 0.15, 'on');
  c.rows = pick([6, 14, 24, 24, 60]);
  if (r() < 0.1) c.height = 160;
  return c;
}
const KEYS = ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Shift+ArrowDown', 'Shift+ArrowRight', 'Shift+ArrowUp', 'Tab', 'Shift+Tab', 'Enter', 'Enter', 'Shift+Enter', 'Escape', 'Escape', 'Delete', 'Backspace', 'F2', 'F2', 'Home', 'End', 'Control+Home', 'Control+End', 'PageDown', 'PageUp', 'Control+ArrowDown', 'Control+Shift+ArrowDown', 'Control+z', 'Control+z', 'Control+y', 'Control+a', 'Space', 'Alt+ArrowDown', 'Control+d', 'Control+r', 'Control+;', 'Shift+Space', 'Control+Space', 'Control+Enter', 'Control+c', 'Control+x', 'Control+v', 'Control+v', 'Shift+F2', 'Shift+F10', 'Control+f', 'Control+h'];
const TEXTS = ['a', 'x1', '12', '-5', 'あ', 'C', '930', '12/5', '赤'];
const PASTES = ['p', '1\t2', '7\n8', 'q\tr\ns\tt', '9\n8\n7\n6\n5\n4\n3\n2\n1', '', '\t\t\n'];
const HANDLES = ['undo', 'undo', 'redo', 'selectCell', 'setActiveCell', 'selectRange', 'selectRanges', 'clearSelection', 'startEditing', 'startEditing', 'focus', 'focusNewRow', 'commitNewRow', 'stopRowEdit', 'applyRowsMod', 'applyRowsDel', 'applyRowsLive', 'applyRowsSaved', 'setCellValues', 'setCellValues', 'insertRows', 'deleteRows', 'moveRow', 'markSaved', 'revertAll', 'revertRow', 'nextChange', 'setPage', 'setPageSize', 'sort', 'sort', 'sortOff', 'filterCat', 'filterQty', 'filterNone', 'filterGlobal', 'filterOff', 'filterOff', 'groupToggle', 'groupsClose', 'groupsOpen', 'treeToggle', 'treeClose', 'treeOpen', 'reveal', 'detail', 'detail', 'detailClose', 'colGroup', 'selectAllRows', 'rowSel', 'clearRowSel', 'openFind', 'closeFind', 'findNext', 'replaceNext', 'replaceAll', 'openNote', 'openFilters', 'closeFilters', 'openAdv', 'scrollBottom', 'scrollTop', 'scrollCell', 'export', 'clearHistory', 'stateRoundTrip'];
const EXT = ['insTop', 'insTop', 'insMid', 'del', 'del', 'delActive', 'mod', 'modActive', 'reverse', 'clone', 'empty', 'restore', 'restore', 'one', 'colHide', 'colHide', 'colRemove', 'colReverse', 'colPin', 'colClone', 'colRestore', 'colRestore', 'colNone', 'readOnly', 'loading', 'unloadAll', 'unloadAll', 'remount', 'blur', 'prop', 'prop', 'reenter', 'reenter', 'rejectNext'];
export function makeOps(seed, steps) {
  const r = rng(seed);
  const pick = (l) => l[Math.floor(r() * l.length)];
  const f = () => Math.round(r() * 1000) / 1000;
  const inter = () => { const x = r(); return x < 0.45 ? null : x < 0.75 ? { ext: pick(EXT), a: f(), b: f() } : { h: pick(HANDLES), a: f(), b: f() }; };
  const ops = [];
  for (let i = 0; i < steps; i += 1) {
    const x = r();
    if (x < 0.13) ops.push({ op: 'click', a: f(), b: f(), mod: pick([null, null, null, 'Shift', 'Control']) });
    else if (x < 0.18) ops.push({ op: 'dbl', a: f(), b: f() });
    else if (x < 0.40) ops.push({ op: 'key', key: pick(KEYS) });
    else if (x < 0.50) ops.push({ op: 'type', text: pick(TEXTS), then: pick(['Enter', 'Tab', 'Escape', null, null]) });
    else if (x < 0.54) ops.push({ op: 'paste', text: pick(PASTES) });
    else if (x < 0.67) ops.push({ op: 'h', name: pick(HANDLES), a: f(), b: f() });
    else if (x < 0.80) ops.push({ op: 'ext', name: pick(EXT), a: f(), b: f() });
    else if (x < 0.83) ops.push({ op: 'drag', a: f(), b: f(), c: f(), d: f(), mod: pick([null, null, 'Control']), during: inter() });
    else if (x < 0.855) ops.push({ op: 'fillDrag', c: f(), d: f(), during: inter() });
    else if (x < 0.88) ops.push({ op: 'rowDrag', a: f(), c: f(), during: inter() });
    else if (x < 0.90) ops.push({ op: 'colDrag', a: f(), c: f(), during: inter() });
    else if (x < 0.93) ops.push({ op: 'ctx', a: f(), b: f(), item: f(), during: inter() });
    else if (x < 0.945) ops.push({ op: 'colMenu', a: f(), item: f(), during: inter() });
    else if (x < 0.96) ops.push({ op: 'header', a: f(), mod: pick([null, 'Shift']) });
    else if (x < 0.97) ops.push({ op: 'btn', sel: pick(['.ssg-tree-toggle', '.ssg-group-toggle', '.ssg-detail-toggle', '.ssg-pager button', '.ssg-bar-chip button', '.ssg-row-header-cell', '.ssg-col-group-toggle', '.ssg-header-filter-input']), a: f() });
    else if (x < 0.98) ops.push({ op: 'imeComp', text: pick(['か', 'きょう']), during: inter() });
    else if (x < 0.984) ops.push({ op: 'outside' });
    else if (x < 0.99) ops.push({ op: 'burst', calls: [0, 1, 2, 3].map(() => (r() < 0.3 ? { ext: pick(EXT), a: f(), b: f() } : { h: pick(HANDLES), a: f(), b: f() })) });
    else ops.push({ op: 'undoRedoAll' });
  }
  return ops;
}