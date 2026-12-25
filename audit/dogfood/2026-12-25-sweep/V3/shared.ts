// V3 の乱数テスト用のページの共通部(React / Solid)。設定 = JSON(?cfg=)から props を組み立て、不変の条件を確かめる。
export type Row = {
  id: number; name: string; qty: number | null; price: number | null; cat: string; tags: string[];
  date: string | null; time: string | null; active: boolean; note: string; owner: { id: number; name: string } | null;
  parent: number | null; label?: boolean;
};
export type Cfg = Record<string, any>;
export const params = new URLSearchParams(location.search);
export const cfg: Cfg = JSON.parse(params.get('cfg') ?? '{}');

const CATS = ['A', 'B', 'C', 'D'];
const TAGS = ['赤', '青', '緑', '白'];
export const makeRow = (id: number): Row => ({
  id,
  name: `名前${id}`,
  qty: (id * 7) % 23,
  price: ((id * 13) % 17) * 100,
  cat: CATS[Math.floor(id / 3) % 4],
  tags: id % 3 === 0 ? [] : [TAGS[id % 4]],
  date: `2026-0${1 + (id % 9)}-1${id % 10}`,
  time: `0${id % 10}:30`,
  active: id % 2 === 0,
  note: id % 4 === 0 ? `長いメモ ${id} です。折り返しを確かめるための文章をここに入れておきます。` : `メモ${id}`,
  owner: id % 5 === 0 ? null : { id: id * 10, name: `担当${id % 6}` },
  parent: id > 5 && id % 4 !== 1 ? Math.floor(id / 4) : null,
});
export function initialRows(): Row[] {
  const n = cfg.rows ?? 24;
  const out: Row[] = [];
  for (let i = 1; i <= n; i += 1) {
    if (cfg.model === 'label' && (i - 1) % 6 === 0) out.push({ ...makeRow(9000 + i), id: 9000 + i, name: `見出し${i}`, label: true, parent: null });
    out.push(makeRow(i));
  }
  return out;
}

const EXPECT: Record<string, (row: Row) => string | null> = {
  id: (r) => String(r.id),
  name: (r) => String(r.name ?? ''),
  qty: (r) => (r.qty == null ? '' : String(r.qty)),
  price: (r) => (r.price == null ? '' : typeof r.price === 'number' ? `¥${r.price}` : String(r.price)),
  cat: (r) => String(r.cat ?? ''),
  tags: (r) => (Array.isArray(r.tags) ? r.tags.join('') : String(r.tags ?? '')),
  date: (r) => String(r.date ?? ''),
  time: (r) => String(r.time ?? ''),
  active: () => null,
  note: (r) => String(r.note ?? ''),
  owner: (r) => (r.owner == null ? '' : typeof r.owner === 'object' ? r.owner.name : String(r.owner)),
  calc: (r) => String((Number(r.qty) || 0) * 2),
};

export function buildColumns(): any[] {
  const c = cfg;
  const cols: any[] = [
    { key: 'id', title: 'ID', width: 60, editable: false, pinned: c.pinLeft ? 'left' : undefined },
    { key: 'name', title: '名前', width: 110, filterType: 'text', pinned: c.pinLeft ? 'left' : undefined, ...(c.reject ? { validate: (x: any) => (String(x.value ?? '').includes('x') ? 'x は使えません' : true), validationMode: 'reject' } : {}) },
    { key: 'qty', title: '数量', width: 80, editor: { type: 'number', ...(c.reject ? { min: -100 } : {}) }, filterType: 'number', aggFunc: 'sum', ...(c.cf ? { conditionalFormat: { type: 'dataBar' } } : {}) },
    { key: 'price', title: '単価', width: 80, editor: { type: 'number' }, valueFormatter: ({ value: v }: any) => (v == null || v === '' ? '' : typeof v === 'number' ? `¥${v}` : String(v)), filterType: 'number' },
    { key: 'cat', title: '分類', width: 80, editor: { type: 'select', options: CATS.map((v) => ({ value: v, label: v })), ...(c.selectSearch ? { search: true } : {}) }, filterType: 'set', ...(c.span ? { spanRows: true } : {}), ...(c.model === 'group' ? { rowGroup: true } : {}) },
    { key: 'tags', title: '札', width: 110, editor: { type: 'select', multiple: true, options: TAGS.map((v) => ({ value: v, label: v })) } },
    { key: 'date', title: '日付', width: 110, editor: { type: 'date' }, filterType: 'dateSet' },
    { key: 'time', title: '時刻', width: 70, editor: { type: 'time' } },
    { key: 'active', title: '有効', width: 60, editor: { type: 'checkbox' } },
    { key: 'note', title: '備考', width: 160, editor: { type: 'text', multiline: true }, ...(c.autoHeight ? { autoHeight: true } : {}), ...(c.wrap ? { wrapText: true } : {}), ...(c.colSpan ? { colSpan: (ctx: any) => (ctx.row.id % 5 === 0 ? 2 : 1) } : {}) },
    { key: 'owner', title: '担当', width: 90, valueFormatter: ({ value: v }: any) => (v == null ? '' : typeof v === 'object' ? v.name : String(v)) },
    { key: 'calc', title: '計算', width: 70, getValue: (r: Row) => (Number(r.qty) || 0) * 2, pinned: c.pinRight ? 'right' : undefined },
  ];
  return cols;
}
const COLUMN_GROUPS = [
  { key: 'g1', title: '金額', children: ['qty', 'price', 'cat'], collapsible: { keep: ['price'] } },
  { key: 'g2', title: '時', children: ['date', 'time'], collapsible: true },
];

export type Host = {
  getRows: () => Row[]; setRows: (next: Row[]) => void; getColumns: () => any[]; setColumns: (next: any[]) => void;
  getNotes: () => any[]; setNotes: (n: any[]) => void; setProps: (patch: Record<string, any>) => void; getProps: () => Record<string, any>;
  mount: (on: boolean) => void; grid: () => any; onSettle?: () => void;
};
export const events: any[] = [];
let reenter: { on: string; call: string } | null = null;
let nextId = 5000;
let host: Host;
const W = window as any;
W.__errors = [];
const origError = console.error.bind(console);
console.error = (...a: any[]) => { W.__errors.push(a.map((x) => (x instanceof Error ? `${x.message}\n${x.stack?.split('\n').slice(0, 6).join('\n')}` : String(x))).join(' ').slice(0, 1500)); origError(...a); };
window.addEventListener('error', (e) => W.__errors.push(`[error] ${e.message} ${(e.error?.stack ?? '').split('\n').slice(0, 6).join('\n')}`));
window.addEventListener('unhandledrejection', (e) => W.__errors.push(`[rejection] ${String((e as any).reason?.stack ?? (e as any).reason)}`));

function fire(name: string) {
  if (!reenter || reenter.on !== name) return;
  const call = reenter.call;
  reenter = null;
  events.push({ type: 'reenter', name, call });
  if (call === 'throw') throw new Error('V3 わざと投げた');
  callHandle(call, 0.3, 0.3);
}

export function commonProps(h: Host): Record<string, any> {
  host = h;
  const c = cfg;
  const p: Record<string, any> = {
    rowKeyGetter: (r: Row) => r.id,
    onRowsChange: (next: Row[]) => {
      if (W.__rejectNext) { W.__rejectNext = false; events.push({ type: 'rowsRejected' }); return; }
      events.push({ type: 'rows', prev: host.getRows(), next });
      host.setRows(next);
      fire('rows');
    },
    onColumnsChange: (next: any[]) => { events.push({ type: 'columns' }); host.setColumns(next); fire('columns'); },
    onActiveCellChange: (x: any) => { events.push({ type: 'active', x: x && { k: x.rowKey, c: x.columnKey } }); fire('active'); },
    onStateChange: () => { fire('state'); },
    onChangesChange: (s: any) => { events.push({ type: 'changes', s }); fire('changes'); },
    onRowSelectionChange: () => { fire('rowSel'); },
    createRow: () => ({ ...makeRow(0), id: (nextId += 1), name: '', qty: null, price: null, cat: '', tags: [], date: null, time: null, active: false, note: '', owner: null, parent: null }),
    createOverflowColumn: undefined,
    height: c.height ?? 380,
    motion: c.motion ?? 'off',
    showFilterChipBar: true,
    enableContextMenu: 'standard',
    localeText: undefined,
  };
  if (c.rowSel) { p.enableRowSelection = true; if (c.rowSel === 'single') p.rowSelectionMode = 'single'; }
  if (c.fill) p.fillHandle = true;
  if (c.newRow) p.newRow = true;
  if (c.editRow) { p.editMode = 'row'; if (c.validateRow) p.validateRow = (r: Row) => (r.name === '' ? { name: '名前は必須です' } : null); }
  if (c.tc) p.trackChanges = c.tc === 'rows' ? { rows: true } : c.tc === 'base' ? { baseline: initialRowsCached(), ...(c.tcOpts ?? {}) } : true;
  if (c.pagination) p.pagination = { pageSize: c.pagination, pageSizeOptions: [5, 10, 20] };
  if (c.total) p.totalRow = true;
  if (c.pinnedRows) { p.pinnedTopRows = [{ ...makeRow(8001), name: '上' }]; p.pinnedBottomRows = [{ ...makeRow(8002), name: '下' }]; }
  if (c.detail) p.detailRow = { render: ({ row }: any) => `詳細 ${row.id}`, height: 60, isExpandable: (r: Row) => r.id % 7 !== 0 };
  if (c.model === 'label') p.labelRow = { isLabelRow: (r: Row) => r.label === true, getLabel: (r: Row) => r.name, sticky: !!c.sticky };
  if (c.model === 'tree') p.treeData = { getParentKey: (r: Row) => r.parent, column: 'name', defaultOpenDepth: 'all' };
  if (c.rowDrag) { p.enableRowDrag = true; p.rowDragMotion = c.rowDrag; }
  if (c.colDragLive) p.columnDragMotion = 'live';
  if (c.rowHeights) p.getRowHeight = (r: Row) => (r.id % 4 === 0 ? 60 : undefined);
  if (c.autoHeight) p.autoHeight = true;
  if (c.columnGroups) p.columnGroups = COLUMN_GROUPS;
  if (c.follow) p.activeCellFollows = 'row';
  if (c.headerFilters) p.headerFilters = c.headerFilters === 2 ? { operators: true } : true;
  if (c.advFilter) p.enableAdvancedFilter = true;
  if (c.find) p.find = { replace: true };
  if (c.notes) { p.onCellNotesChange = (n: any[]) => { events.push({ type: 'notes' }); host.setNotes(n); fire('notes'); }; }
  if (c.ime) p.imeDirectInput = true;
  if (c.rich) { p.copyFormat = 'rich'; p.copyHeaders = true; }
  if (c.deco) p.rangeDecorations = [{ id: 'd', rowKeys: [2, 3, 4], columnKeys: ['name', 'qty', 'price'], label: 'AI' }];
  if (c.hl) p.highlightChanges = true;
  if (c.cross) p.hoverHighlight = 'cross';
  if (c.enterMove) p.editorEnterMove = c.enterMove;
  if (c.canEdit) p.canEditCell = (_r: number, _c: number, row: Row) => row.id % 6 !== 0;
  if (c.hint) p.scrollHint = { hintColumn: 'name' };
  return p;
}
let cachedInitial: Row[] | null = null;
export const initialRowsCached = () => (cachedInitial ??= initialRows());

const at = <T,>(list: readonly T[], f: number): T | undefined => list[Math.min(list.length - 1, Math.floor(f * list.length))];
const COLS = ['name', 'qty', 'price', 'cat', 'tags', 'date', 'time', 'active', 'note', 'owner'];

// ハンドルのメソッドを 1 つ呼ぶ。a, b は 0..1。
export function callHandle(name: string, a: number, b: number) {
  const g = host.grid();
  if (!g) return 'nogrid';
  const rows = host.getRows();
  const row = at(rows, a);
  const col = at(COLS, b)!;
  const viewCount = (() => { let i = 0; while (i < 400 && g.getRowKey(i) !== null) i += 1; return Math.max(i, 1); })();
  const vr = Math.floor(a * (viewCount + 2)) - 1;
  const vc = Math.floor(b * 15) - 1;
  if (['applyRowsLive', 'applyRowsSaved', 'clearHistory'].includes(name)) W.__base = null;
  switch (name) {
    case 'undo': g.undo(); break;
    case 'redo': g.redo(); break;
    case 'selectCell': g.selectCell(vr, vc, { scrollIntoView: b > 0.5 }); break;
    case 'setActiveCell': g.setActiveCell(b > 0.9 ? null : { row: vr, col: vc }); break;
    case 'selectRange': g.selectRange({ start: { row: vr, col: vc }, end: { row: vr + 3, col: vc + 2 } }); break;
    case 'selectRanges': g.selectRanges([{ type: 'cell', range: { start: { row: vr, col: vc }, end: { row: vr + 1, col: vc + 1 } } }, { type: 'row', startRow: Math.max(0, vr), endRow: Math.max(0, vr) + 1 } as any].slice(0, 1 + Math.round(b))); break;
    case 'clearSelection': g.clearSelection(); break;
    case 'startEditing': g.startEditing(vr, vc); break;
    case 'focus': g.focus(); break;
    case 'focusNewRow': g.focusNewRow(); break;
    case 'commitNewRow': g.commitNewRow(); break;
    case 'stopRowEdit': g.stopRowEdit(b > 0.5 ? { cancel: true } : undefined); break;
    case 'applyRowsMod': if (row) g.applyRows((prev: Row[]) => prev.map((r) => (r.id === row.id ? { ...r, name: `${r.name}+` } : r))); break;
    case 'applyRowsDel': if (row) g.applyRows((prev: Row[]) => prev.filter((r) => r.id !== row.id)); break;
    case 'applyRowsLive': if (row) g.applyRows((prev: Row[]) => prev.map((r) => (r.id === row.id ? { ...r, price: (r.price ?? 0) + 1 } : r)), { undoable: false }); break;
    case 'applyRowsSaved': if (row) g.applyRows((prev: Row[]) => prev.map((r) => (r.id === row.id ? { ...r, note: `${r.note}s` } : r)), { asSaved: true }); break;
    case 'setCellValues': if (row) g.setCellValues([{ rowKey: row.id, columnKey: col, value: col === 'tags' ? ['赤'] : col === 'active' ? true : col === 'date' ? '2026-01-05' : col === 'time' ? '10:00' : '7' }]); break;
    case 'insertRows': g.insertRows(row && b > 0.3 ? { count: 1, before: row.id } : { values: [{ name: '新' }] }); break;
    case 'deleteRows': if (row) g.deleteRows([row.id]); break;
    case 'moveRow': if (row) g.moveRow(row.id, Math.floor(b * rows.length)); break;
    case 'markSaved': g.markChangesSaved(); break;
    case 'revertAll': g.revertChanges(); break;
    case 'revertRow': if (row) g.revertChanges([row.id]); break;
    case 'nextChange': g.goToNextChange(); break;
    case 'setPage': g.setPage(Math.floor(a * 4)); break;
    case 'setPageSize': g.setPageSize([5, 10, 20][Math.floor(b * 3)]); break;
    case 'sort': g.applyState({ sort: [{ columnKey: at(['qty', 'price', 'name', 'cat'], a)!, direction: b > 0.5 ? 'asc' : 'desc' }] }); break;
    case 'sortOff': g.applyState({ sort: [] }); break;
    case 'filterCat': g.applyState({ filters: { globalText: '', columnFilters: { cat: { kind: 'set', mode: 'include', values: a > 0.5 ? ['A'] : ['A', 'C'] } } } }); break;
    case 'filterQty': g.applyState({ filters: { globalText: '', columnFilters: { qty: { kind: 'number', raw: '>=10', parsed: { mode: 'comparison', operator: '>=', value: 10 } } } } }); break;
    case 'filterNone': g.applyState({ filters: { globalText: '', columnFilters: { qty: { kind: 'number', raw: '>=1000', parsed: { mode: 'comparison', operator: '>=', value: 1000 } } } } }); break;
    case 'filterGlobal': g.applyState({ filters: { globalText: a > 0.5 ? '1' : '名前2', columnFilters: {} } }); break;
    case 'filterOff': g.applyState({ filters: { globalText: '', columnFilters: {} } }); break;
    case 'groupToggle': { const gr = at(g.getGroupRows() as any[], a); if (gr) g.setGroupCollapsed(gr.groupKey, !gr.collapsed); break; }
    case 'groupsClose': g.collapseAllGroups(); break;
    case 'groupsOpen': g.expandAllGroups(); break;
    case 'treeToggle': if (row) g.setTreeRowOpen(row.id, b > 0.5); break;
    case 'treeClose': g.collapseAllTreeRows(); break;
    case 'treeOpen': g.expandAllTreeRows(); break;
    case 'reveal': if (row) g.revealRow(row.id, { columnKey: col }); break;
    case 'detail': if (row) g.setDetailRowExpanded(row.id, b > 0.3); break;
    case 'detailClose': g.collapseAllDetailRows(); break;
    case 'colGroup': g.setColumnGroupOpen(a > 0.5 ? 'g1' : 'g2', b > 0.5); break;
    case 'selectAllRows': g.selectAllRows(); break;
    case 'rowSel': if (row) g.setRowSelection({ type: b > 0.5 ? 'include' : 'exclude', rowKeys: [row.id] }); break;
    case 'clearRowSel': g.clearRowSelection(); break;
    case 'openFind': g.openFind({ query: a > 0.5 ? '1' : 'A', replace: b > 0.5 }); break;
    case 'closeFind': g.closeFind(); break;
    case 'findNext': g.findNext(); break;
    case 'replaceNext': g.replaceNext('z'); break;
    case 'replaceAll': void g.replaceAll('z'); break;
    case 'openNote': g.openCellNote(Math.max(0, vr), Math.max(0, vc)); break;
    case 'openFilters': g.openFilterManager(); break;
    case 'closeFilters': g.closeFilterManager(); break;
    case 'openAdv': g.openAdvancedFilter(); break;
    case 'scrollBottom': g.scrollToBottom(); break;
    case 'scrollTop': g.scrollToTop(); break;
    case 'scrollCell': g.scrollToCell(Math.max(0, vr), Math.max(0, vc), { align: at(['auto', 'start', 'center', 'end'], b) as any }); break;
    case 'export': g.exportCsv({ scope: at(['view', 'raw', 'selection', 'page'], a) as any }); g.getExportData({ scope: at(['view', 'raw', 'selection', 'page'], b) as any, includeCellSpans: true, includeNotes: true, includeTotalRow: true, includeColumnGroups: true }); break;
    case 'clearHistory': g.clearUndoHistory(); break;
    case 'stateRoundTrip': g.applyState(g.getState()); break;
    default: throw new Error(`callHandle ${name}`);
  }
  return 'ok';
}

// 外からの変更(親のコードがする)。
export function external(name: string, a: number, b: number) {
  const rows = host.getRows();
  const g = host.grid();
  const row = at(rows, a);
  const setRowsBase = host.setRows;
  void setRowsBase;
  if (['insTop', 'insMid', 'del', 'delActive', 'mod', 'modActive', 'reverse', 'clone', 'empty', 'restore', 'one', 'remount'].includes(name)) queueMicrotask(() => { if (name === 'remount' || host.getRows() !== rows) W.__base = JSON.stringify(host.getRows()); });
  const activeKey = (() => { try { const ac = g?.getActiveCell(); return ac ? g.getRowKey(ac.row) : null; } catch { return null; } })();
  events.push({ type: 'ext', name });
  switch (name) {
    case 'insTop': host.setRows([{ ...makeRow((nextId += 1)), parent: null }, ...rows]); break;
    case 'insMid': { const i = Math.floor(a * rows.length); host.setRows([...rows.slice(0, i), { ...makeRow((nextId += 1)), parent: null }, ...rows.slice(i)]); break; }
    case 'del': if (row) host.setRows(rows.filter((r) => r !== row)); break;
    case 'delActive': if (activeKey !== null) host.setRows(rows.filter((r) => r.id !== activeKey)); break;
    case 'mod': if (row) host.setRows(rows.map((r) => (r === row ? { ...r, name: `${r.name}'`, qty: (r.qty ?? 0) + 1 } : r))); break;
    case 'modActive': if (activeKey !== null) host.setRows(rows.map((r) => (r.id === activeKey ? { ...r, name: `${r.name}"`, qty: (r.qty ?? 0) + 3, cat: 'B' } : r))); break;
    case 'reverse': host.setRows([...rows].reverse()); break;
    case 'clone': host.setRows(rows.map((r) => ({ ...r }))); break;
    case 'empty': host.setRows([]); break;
    case 'restore': host.setRows(initialRows()); break;
    case 'one': host.setRows(rows.slice(0, 1)); break;
    case 'colHide': { const k = at(COLS, a); host.setColumns(host.getColumns().map((c) => (c.key === k ? { ...c, visible: c.visible === false } : c))); break; }
    case 'colRemove': { const k = at(COLS, a); host.setColumns(host.getColumns().filter((c) => c.key !== k)); break; }
    case 'colReverse': host.setColumns([...host.getColumns()].reverse()); break;
    case 'colPin': { const k = at(COLS, a); host.setColumns(host.getColumns().map((c) => (c.key === k ? { ...c, pinned: at(['left', 'right', undefined], b) } : c))); break; }
    case 'colClone': host.setColumns(host.getColumns().map((c) => ({ ...c }))); break;
    case 'colRestore': host.setColumns(buildColumns()); break;
    case 'colNone': host.setColumns([]); break;
    case 'readOnly': host.setProps({ readOnly: !host.getProps().readOnly }); break;
    case 'loading': host.setProps({ loading: !host.getProps().loading }); break;
    case 'unloadAll': host.setProps({ loading: false, readOnly: false }); break;
    case 'remount': host.mount(false); requestAnimationFrame(() => host.mount(true)); break;
    case 'blur': window.dispatchEvent(new Event('blur')); break;
    case 'rejectNext': W.__rejectNext = true; break;
    case 'prop': { const [k, on] = at(TOGGLES, a)!; const cur = host.getProps(); host.setProps({ [k]: k in cur && cur[k] !== undefined && cur[k] !== false ? off(k) : on() }); break; }
    case 'reenter': reenter = { on: at(['rows', 'rows', 'active', 'state', 'changes', 'columns', 'rowSel'], a)!, call: at(REENTER_CALLS, b)! }; break;
    default: throw new Error(`external ${name}`);
  }
}
const off = (k: string) => (k === 'pagination' || k === 'editMode' || k === 'activeCellFollows' ? undefined : false);
const TOGGLES: [string, () => any][] = [
  ['pagination', () => ({ pageSize: 7, pageSizeOptions: [7, 20] })],
  ['editMode', () => 'row'],
  ['activeCellFollows', () => 'row'],
  ['totalRow', () => true],
  ['newRow', () => true],
  ['trackChanges', () => true],
  ['enableRowDrag', () => true],
  ['enableRowSelection', () => true],
  ['fillHandle', () => true],
  ['headerFilters', () => true],
  ['imeDirectInput', () => true],
  ['find', () => ({ replace: true })],
  ['multiRangeSelection', () => true],
];
const REENTER_CALLS = ['undo', 'redo', 'applyRowsMod', 'applyRowsDel', 'setCellValues', 'insertRows', 'deleteRows', 'sort', 'filterCat', 'clearSelection', 'selectCell', 'startEditing', 'stopRowEdit', 'commitNewRow', 'moveRow', 'revertAll', 'markSaved', 'setPage', 'clearHistory', 'stateRoundTrip', 'throw'];

// ---- 見る側 ----
const root = () => document.querySelector<HTMLElement>('.ssg-root');
export function visibleCells() {
  const sc = document.querySelector<HTMLElement>('.ssg-scroll-container');
  if (!sc) return [];
  const list: { x: number; y: number; w: number; h: number; r: number; k: string; c: string }[] = [];
  document.querySelectorAll<HTMLElement>('.ssg-body-row[data-row-index] .ssg-body-cell[data-ssg-col-key]').forEach((el) => {
    const b = el.getBoundingClientRect();
    const x = b.left + b.width / 2; const y = b.top + Math.min(b.height / 2, 16);
    const hit = document.elementFromPoint(x, y);
    if (!hit || !(el === hit || el.contains(hit))) return;
    const rowEl = el.closest<HTMLElement>('.ssg-body-row')!;
    list.push({ x, y, w: b.width, h: b.height, r: Number(rowEl.dataset.rowIndex), k: rowEl.dataset.rowKey ?? '', c: el.dataset.ssgColKey ?? '' });
  });
  return list;
}
export function pickCell(a: number, b: number) {
  const cells = visibleCells();
  const rs = [...new Set(cells.map((c) => c.r))].sort((x, y) => x - y);
  const r = at(rs, a);
  return at(cells.filter((c) => c.r === r).sort((x, y) => x.x - y.x), b) ?? null;
}
export function pickEl(selector: string, a: number) {
  const list = [...document.querySelectorAll<HTMLElement>(selector)].filter((el) => {
    const b = el.getBoundingClientRect();
    if (b.width === 0 || b.height === 0) return false;
    const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
    return hit !== null && (el === hit || el.contains(hit) || hit.contains(el));
  });
  const el = at(list, a);
  if (!el) return null;
  const b = el.getBoundingClientRect();
  return { x: b.left + b.width / 2, y: b.top + b.height / 2, text: el.textContent?.slice(0, 30) ?? '', n: list.length };
}
function colKeyAt(g: any, col: number): string | null {
  for (const c of host.getColumns()) if (g.getColIndex(c.key) === col) return c.key;
  return null;
}
export function snapshot() {
  const g = host.grid();
  const owner = document.querySelector<HTMLElement>('.ssg-body-cell[aria-owns]');
  const editorEl = document.querySelector<HTMLElement>('.ssg-cell-editor');
  let active: any = null; let ranges: any[] = [];
  try { active = g?.getActiveCell() ?? null; ranges = g?.getSelectionRanges() ?? []; } catch { /* */ }
  const sel: string[] = [];
  if (g) {
    const cols = host.getColumns().map((c) => [g.getColIndex(c.key), c.key] as [number, string]).filter((x) => x[0] >= 0);
    const cnt = Math.max(1, g.getRowCounts?.().shown ?? 0) + 60;
    for (const s of ranges) {
      let r0 = 0; let r1 = cnt; let c0 = 0; let c1 = 999;
      if (s.type === 'cell') { r0 = Math.min(s.range.start.row, s.range.end.row); r1 = Math.max(s.range.start.row, s.range.end.row); c0 = Math.min(s.range.start.col, s.range.end.col); c1 = Math.max(s.range.start.col, s.range.end.col); }
      else if (s.type === 'row') { r0 = s.startRow; r1 = s.endRow; } else { c0 = s.startCol; c1 = s.endCol; }
      for (let r = r0; r <= Math.min(r1, r0 + 200); r += 1) { const k = g.getRowKey(r); if (k === null) continue; for (const [i, ck] of cols) if (i >= c0 && i <= c1) sel.push(`${k}/${ck}`); }
    }
  }
  const p = host.getProps();
  return {
    editing: !!editorEl, edit: owner ? `${owner.closest<HTMLElement>('.ssg-body-row')?.dataset.rowKey}/${owner.dataset.ssgColKey}` : null,
    active: active && g ? `${g.getRowKey(active.row)}/${colKeyAt(g, active.col)}` : null, sel,
    focus: document.activeElement?.closest?.('.ssg-find-bar, .ssg-popover, .ssg-filter-popover, .ssg-note-editor, .ssg-menu-panel, .ssg-header-filter-row, [role="dialog"], [role="menu"], .ssg-pager') ? 'popup' : document.activeElement?.closest?.('.ssg-root') ? 'grid' : 'out',
    busy: !!p.readOnly || !!p.loading, canUndo: g?.canUndo(), rowEdit: document.querySelector('.ssg-body-row--row-editing') !== null, menu: document.querySelector('[role="menu"]') !== null,
  };
}

const rowText = (r: Row) => JSON.stringify(r);
let filterCheck = true;
export function setFilterCheck(on: boolean) { filterCheck = on; }

export function check(): string[] {
  const out: string[] = [];
  const g = host.grid();
  const r = root();
  if (!r) return ['ルートが無い'];
  if (!g) return ['ハンドルが無い'];
  if (W.__noCheck) return [];
  const rows = host.getRows();
  const byKey = new Map(rows.map((x) => [String(x.id), x]));
  const cols = host.getColumns();
  const p = host.getProps();
  // 行のキーと番号の対応、キーの重なり
  const pi = g.getPageInfo?.();
  const pageStart = pi && pi.pageSize ? pi.firstRow : 0;
  const seen = new Map<string, Set<string>>();
  let checkedCells = 0;
  document.querySelectorAll<HTMLElement>('.ssg-body-row[data-row-index]').forEach((el) => {
    const key = el.dataset.rowKey ?? '';
    const pane = el.dataset.pane ?? el.closest<HTMLElement>('[data-pane]')?.dataset.pane ?? '';
    const s = seen.get(pane) ?? new Set();
    if (el.matches('.ssg-body-row--removed, [data-ssg-new-row], .ssg-body-row--new, [data-ssg-row-pinned], .ssg-pinned-row')) return;
    if (el.closest('.ssg-pinned-rows, [class*="pinned-row"]')) return;
    if (el.closest('.ssg-drag-ghost')) return;
    const idx = Number(el.dataset.rowIndex) + pageStart;
    if (key !== '' && !el.className.includes('group')) {
      if (s.has(key)) out.push(`行 ${key} が ${pane} に 2 つ描かれている`);
      s.add(key); seen.set(pane, s);
      const k = g.getRowKey(idx);
      if (String(k) !== key) out.push(`行番号 ${idx} の getRowKey=${String(k)} と画面の ${key} が違う`);
    }
    const row = byKey.get(key);
    if (!row) { if (key !== '' && !el.className.includes('group') && !key.startsWith('group')) out.push(`画面の行 ${key} が rows に無い (${el.className})`); return; }
    if (row.label || el.classList.contains('ssg-body-row--row-editing')) return;
    el.querySelectorAll<HTMLElement>('.ssg-body-cell[data-ssg-col-key]').forEach((c) => {
      const ck = c.dataset.ssgColKey ?? '';
      const f = EXPECT[ck];
      if (!f) return;
      if (c.querySelector('.ssg-cell-editor, input:not([type="checkbox"]), textarea, .ssg-diff-original')) return;
      if (c.className.includes('tree-aggregate')) return;
      if (ck === 'active') {
        const box = c.querySelector<HTMLInputElement>('input[type="checkbox"], [role="checkbox"]') ?? (c.getAttribute('role') === 'checkbox' ? c : null);
        return void box;
      }
      const exp = f(row);
      const got = (c.textContent ?? '').replace(/^[▾▸]/, '').trim();
      checkedCells += 1;
      if (exp !== null && got !== exp.trim() && got.replace(/\s+/g, '') !== exp.replace(/\s+/g, '')) out.push(`セル ${key}/${ck} の画面「${got.slice(0, 40)}」がデータ「${exp.slice(0, 40)}」と違う (${c.className.slice(0, 120)})`);
    });
  });
  // アクティブセル
  const ac = g.getActiveCell();
  let viewCount = 0;
  while (viewCount < 2000 && (g.getRowKey(viewCount) !== null || isGroupIndex(g, viewCount))) viewCount += 1;
  const visibleColCount = document.querySelectorAll('.ssg-header-cell[data-ssg-col-key]').length;
  if (ac) {
    const k = g.getRowKey(ac.row);
    if (ac.row < 0 || ac.col < 0) out.push(`アクティブセルが負 ${JSON.stringify(ac)}`);
    if (k !== null && !byKey.has(String(k))) out.push(`アクティブセルの行 ${String(k)} が rows に無い`);
    if (k !== null && byKey.get(String(k))?.label && rows.some((x) => !x.label)) out.push(`アクティブセルがラベル行 ${String(k)}`);
    const total = cols.filter((c) => c.visible !== false).length + 4;
    if (ac.col >= total && cols.length > 0) out.push(`アクティブセルの列 ${ac.col} が列の数 ${total} を超える`);
  }
  // 選択の範囲
  for (const s of g.getSelectionRanges() as any[]) {
    if (s.type === 'cell') {
      const { start, end } = s.range;
      if ([start.row, start.col, end.row, end.col].some((v: number) => v < 0 || !Number.isFinite(v))) out.push(`選択が負 ${JSON.stringify(s)}`);
    }
  }
  // 要素の重なり(中央のペインの行の間)
  const center = [...document.querySelectorAll<HTMLElement>('.ssg-center-pane .ssg-body-row[data-row-index]')].filter((el) => !el.closest('[class*="pinned-row"]'));
  if ((p.motion ?? cfg.motion ?? 'off') === 'off' && !cfg.span) {
    const rects = center.map((el) => ({ i: Number(el.dataset.rowIndex), b: el.getBoundingClientRect(), c: el.className })).sort((x, y) => x.i - y.i);
    for (let i = 1; i < rects.length; i += 1) {
      const prev = rects[i - 1]; const cur = rects[i];
      if (cur.b.top < prev.b.bottom - 1.5 && !/sticky/.test(cur.c + prev.c)) out.push(`行 ${prev.i} と ${cur.i} が重なる ${prev.b.bottom.toFixed(1)} > ${cur.b.top.toFixed(1)}`);
    }
  }
  // アクティブセルの枠・エディタの場所 = セルの場所
  if ((p.motion ?? cfg.motion ?? 'off') === 'off' && !cfg.span && !cfg.colSpan) {
    const near = (x: DOMRect, y: DOMRect, size: boolean) => Math.abs(x.left - y.left) < 2.5 && Math.abs(x.top - y.top) < 2.5 && (!size || (Math.abs(x.width - y.width) < 3 && Math.abs(x.height - y.height) < 3));
    if (ac) {
      const ck = colKeyAt(g, ac.col);
      const cell = ck && document.querySelector<HTMLElement>(`.ssg-body-row[data-row-index="${ac.row - pageStart}"] .ssg-body-cell[data-ssg-col-key="${ck}"]`);
      const ov = [...document.querySelectorAll<HTMLElement>('.ssg-active-cell-overlay')];
      if (cell && ov.length === 0 && !document.querySelector('.ssg-cell-editor')) out.push('アクティブセルがあるのに枠が無い');
      if (cell && ov.length > 0 && !ov.some((o) => near(o.getBoundingClientRect(), cell.getBoundingClientRect(), true))) out.push(`アクティブセルの枠 ${JSON.stringify(ov.map((o) => o.getBoundingClientRect()).map((x) => [x.left, x.top, x.width, x.height]))} がセル ${JSON.stringify([cell.getBoundingClientRect()].map((x) => [x.left, x.top, x.width, x.height]))} と違う`);
    } else if (document.querySelector('.ssg-active-cell-overlay')) out.push('アクティブセルが無いのに枠がある');
    const own = document.querySelector<HTMLElement>('.ssg-body-cell[aria-owns]'); const ed = document.querySelector<HTMLElement>('.ssg-cell-editor');
    if (own && ed && !cfg.rowHeights && !near(ed.getBoundingClientRect(), own.getBoundingClientRect(), false) && !ed.className.includes('tree-inset')) out.push(`エディタの場所がセル ${own.dataset.ssgColKey} と違う ${JSON.stringify([ed, own].map((e) => e.getBoundingClientRect()).map((x) => [x.left, x.top]))}`);
    if (ed && !own && document.querySelector('.ssg-body-row')) out.push('エディタが開いているのに編集中のセルが無い');
  }
  // 平らな表の並びと件数
  const st0 = g.getState();
  const sortList = Array.isArray(st0.sort) ? st0.sort : st0.sort ? [st0.sort] : [];
  const st = { ...st0, sort: sortList[0] ?? null };
  const flat = (!cfg.model || cfg.model === 'flat') && !p.pagination && !cfg.pagination && !(p.trackChanges?.changedOnly) && !(cfg.tcOpts && cfg.tc === 'base') && !p.newRow && !cfg.newRow;
  if (flat && filterCheck) {
    const cf = st.filters.columnFilters as any; const keys = Object.keys(cf);
    const simple = st.filters.globalText === '' && !st.filters.advancedFilter && keys.every((k) => (k === 'cat' && cf[k].kind === 'set' && cf[k].mode === 'include') || (k === 'qty' && cf[k].kind === 'number' && cf[k].parsed?.mode === 'comparison' && cf[k].parsed.operator === '>='));
    const colKeys = new Set(cols.map((c) => c.key));
    if (simple) {
      const expected = rows.filter((x) => keys.every((k) => (!colKeys.has(k) ? true : k === 'cat' ? cf.cat.values.includes(x.cat) : typeof x.qty === 'number' && x.qty >= cf.qty.parsed.value)));
      const got: string[] = [];
      for (let i = 0; i < viewCount; i += 1) got.push(String(g.getRowKey(i)));
      if (got.length !== expected.length) out.push(`見える行の数 ${got.length} ≠ 期待 ${expected.length} (filters=${JSON.stringify(cf).slice(0, 120)})`);
      else if (sortList.length > 1) { /* 複数の並べ替えは見ない */ }
      else if (!st.sort || !colKeys.has(st.sort.columnKey)) {
        const e = expected.map((x) => String(x.id));
        if (e.join() !== got.join()) out.push(`並びが違う ${got.join().slice(0, 80)} ≠ ${e.join().slice(0, 80)}`);
      } else if (st.sort.columnKey === 'qty' || st.sort.columnKey === 'price') {
        const vals = got.map((k) => (byKey.get(k) as any)?.[st.sort!.columnKey]);
        const nums = vals.filter((v) => typeof v === 'number');
        const dir = st.sort.direction === 'asc' ? 1 : -1;
        for (let i = 1; i < nums.length; i += 1) if ((nums[i] - nums[i - 1]) * dir < 0) { out.push(`並べ替え ${st.sort.columnKey} ${st.sort.direction} が崩れている`); break; }
      }
      const rc = g.getRowCounts();
      if (rc.total !== rows.length) out.push(`getRowCounts().total ${rc.total} ≠ ${rows.length}`);
      if (rc.shown !== expected.length) out.push(`getRowCounts().shown ${rc.shown} ≠ ${expected.length}`);
    }
  }
  // 変更の追跡のクラスと getChanges の一致
  const tc = p.trackChanges ?? undefined;
  if (tc) {
    const ch = g.getChanges();
    for (const x of ch.rows) {
      const cur = byKey.get(String(x.rowKey));
      if (!cur) { out.push(`getChanges の行 ${String(x.rowKey)} が rows に無い`); continue; }
      if (cur !== x.row) out.push(`getChanges の row が今の行でない ${String(x.rowKey)}`);
      for (const k of x.columnKeys) if (Object.is((x.row as any)[k], (x.original as any)[k])) out.push(`getChanges ${String(x.rowKey)}/${k} は変わっていないのに未保存`);
    }
    if (ch.cellCount !== ch.rows.reduce((n: number, x: any) => n + x.columnKeys.length, 0)) out.push('getChanges の cellCount が合わない');
    W.__tcCheck?.(ch, out, byKey);
  }
  void checkedCells; void visibleColCount; void rowText;
  return [...new Set(out)].slice(0, 6);
}
function isGroupIndex(g: any, i: number): boolean {
  if (cfg.model !== 'group') return false;
  return i < W.__groupUpper?.(g, i);
}
W.__groupUpper = (g: any, i: number) => {
  // グループ行は getRowKey が null。表示の行の数は aria-rowcount から取る。
  const rc = Number(document.querySelector('[role="grid"]')?.getAttribute('aria-rowcount') ?? 0);
  void g; void i;
  return rc - 2;
};

export function install(h: Host) {
  host = h;
  W.__v3 = {
    cfg, host, events, snapshot, check, visibleCells, pickCell, pickEl, callHandle, external, rows: () => host.getRows(), rowsJson: () => JSON.stringify(host.getRows()), grid: () => host.grid(),
    takeEvents: () => events.splice(0).map((e) => {
      if (e.type !== 'rows') return e;
      const prev = new Map((e.prev as Row[]).map((r) => [r.id, r]));
      const next = new Map((e.next as Row[]).map((r) => [r.id, r]));
      const cells: string[] = []; const added: number[] = []; const removed: number[] = [];
      next.forEach((r, k) => { const q = prev.get(k); if (!q) added.push(k); else if (q !== r) for (const c of Object.keys(r)) if (JSON.stringify((r as any)[c]) !== JSON.stringify((q as any)[c])) cells.push(`${k}/${c}`); });
      prev.forEach((_r, k) => { if (!next.has(k)) removed.push(k); });
      const bad = (e.next as any[]).some((r) => r == null || typeof r !== 'object');
      return { type: 'rows', cells: cells.slice(0, 60), added, removed, bad, n: next.size, dup: next.size !== (e.next as Row[]).length };
    }),
  };
  // 1 手の後をまとめて見る(往復を減らす)
  W.__v3.after = async (rowEditProp: boolean) => {
    void rowEditProp;
    const wait = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 0))));
    await wait();
    let bad = check();
    if (bad.length) { await new Promise((r) => setTimeout(r, 400)); bad = check(); }
    return { bad, evs: W.__v3.takeEvents(), errs: W.__errors.splice(0), s: snapshot(), rowEditProp: host.getProps().editMode === 'row' };
  };
  if (W.__base === undefined) W.__base = JSON.stringify(host.getRows());
  W.__ready = true;
}