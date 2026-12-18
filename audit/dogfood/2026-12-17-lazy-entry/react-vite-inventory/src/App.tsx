import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ENTRY,
  SpreadsheetGrid,
  preloadGridFeatures,
  type GridCellNote,
  type GridColumn,
  type GridColumnGroup,
  type GridRangeDecoration,
  type SpreadsheetGridHandle,
} from '@app/grid';
import { CATEGORIES, STATUSES, WAREHOUSES, makeRows, type Item } from './data';

const ROW_COUNT = Number(new URLSearchParams(location.search).get('rows') ?? 20000);
// ?native=1 で date 列を picker: 'native' にする(後から読む機能を使わない素の表にする)
const NATIVE_DATE = new URLSearchParams(location.search).get('native') === '1';
const initialRows = makeRows(ROW_COUNT);

// 画面のチェックボックスで足す機能
const FEATURES = [
  ['find', '検索 (find)'],
  ['findReplace', '置換 (find.replace)'],
  ['pagination', 'ページ送り'],
  ['columnGroups', '列のグループ'],
  ['totalRow', '合計行'],
  ['fillHandle', 'フィルハンドル'],
  ['rowDrag', '行ドラッグ'],
  ['contextMenu', '右クリック standard'],
  ['trackChanges', '変更の追跡'],
  ['cellNotes', 'メモ'],
  ['rangeDecorations', '範囲の飾り'],
  ['conditionalFormat', '条件付き書式'],
  ['treeData', 'ツリー'],
  ['headerFilters', '見出しのフィルター欄'],
  ['pinnedRows', '固定行(上)'],
  ['newRow', '入力行'],
  ['richCopy', '書式つきコピー'],
  ['rowEdit', '行単位の編集'],
  ['printShortcut', 'Ctrl+P で印刷'],
  ['advancedFilter', '詳細フィルター'],
  ['loadingProp', 'loading(比べる用)'],
] as const;
type FeatureKey = (typeof FEATURES)[number][0];
type Flags = Record<FeatureKey, boolean>;

const initialFlags = (): Flags => {
  const flags = Object.fromEntries(FEATURES.map(([k]) => [k, false])) as Flags;
  // ?on=find,pagination で最初から入れて開く
  const on = new URLSearchParams(location.search).get('on');
  for (const k of on ? on.split(',') : []) if (k in flags) flags[k as FeatureKey] = true;
  return flags;
};

const rowKeyGetter = (row: Item) => row.id;
const getParentKey = (row: Item) => row.parentId;
let nextId = ROW_COUNT + 1;
const createRow = (): Item => ({
  id: `NEW-${nextId++}`,
  parentId: null,
  name: '',
  category: '文具',
  warehouse: '東京',
  qty: 0,
  unitPrice: 0,
  reorderPoint: 50,
  status: '在庫あり',
  updatedAt: '2026-12-17',
  supplier: '',
  memo: '',
});

const toOptions = (list: readonly string[]) => list.map((v) => ({ value: v, label: v }));

function makeColumns(cf: boolean): GridColumn<Item>[] {
  return [
    { key: 'id', title: '品番', width: 110, readOnly: true, pinned: 'left', filterType: 'text' },
    { key: 'name', title: '品名', width: 180, filterType: 'text' },
    { key: 'category', title: '分類', width: 90, editor: { type: 'select', options: toOptions(CATEGORIES) }, filterType: 'set' },
    { key: 'warehouse', title: '倉庫', width: 90, editor: { type: 'select', options: toOptions(WAREHOUSES) }, filterType: 'set' },
    {
      key: 'qty',
      title: '在庫数',
      width: 100,
      align: 'right',
      editor: { type: 'number', min: 0 },
      filterType: 'number',
      aggFunc: 'sum',
      ...(cf ? { conditionalFormat: { dataBar: { color: '#4c8bf5' } } } : {}),
    },
    { key: 'unitPrice', title: '単価', width: 100, align: 'right', editor: { type: 'number' }, filterType: 'number', aggFunc: 'avg' },
    {
      key: 'amount',
      title: '金額',
      width: 120,
      align: 'right',
      editable: false,
      getValue: (row) => row.qty * row.unitPrice,
      aggFunc: 'sum',
      ...(cf ? { conditionalFormat: { colorScale: {} } } : {}),
    },
    { key: 'reorderPoint', title: '発注点', width: 80, align: 'right', editor: { type: 'number' } },
    {
      key: 'status',
      title: '状態',
      width: 110,
      editor: { type: 'select', options: toOptions(STATUSES) },
      filterType: 'set',
      ...(cf ? { conditionalFormat: { chips: { 在庫あり: 'good', 残りわずか: 'warning', 欠品: 'critical', 発注済み: 'info' } } } : {}),
    },
    { key: 'updatedAt', title: '更新日', width: 120, editor: NATIVE_DATE ? { type: 'date', picker: 'native' } : { type: 'date' }, filterType: 'date' },
    { key: 'supplier', title: '仕入先', width: 120, filterType: 'text' },
    { key: 'memo', title: 'メモ', width: 160 },
  ];
}

const columnGroups: GridColumnGroup[] = [
  { key: 'item', title: '品目', children: ['name', 'category', 'warehouse'] },
  { key: 'stock', title: '在庫と金額', children: ['qty', 'unitPrice', 'amount', 'reorderPoint'], collapsible: true },
];

const decorations: GridRangeDecoration[] = [
  { id: 'check', rowKeys: ['SKU-00003', 'SKU-00004', 'SKU-00005'], columnKeys: ['qty', 'unitPrice'], label: '要確認', color: '#d93025' },
];

const pinnedTop: Item[] = [{ ...createRow(), id: 'TARGET', name: '目標', qty: 300, unitPrice: 1000 }];

type LogEntry = string;

declare global {
  interface Window {
    __app?: {
      setFlag: (key: FeatureKey, on: boolean) => void;
      handle: () => SpreadsheetGridHandle<Item> | null;
      rows: () => Item[];
      log: LogEntry[];
      entry: string;
      setMounted: (on: boolean) => void;
      notes: () => GridCellNote[];
      preload: typeof preloadGridFeatures;
    };
  }
}

export function App() {
  const [flags, setFlags] = useState<Flags>(initialFlags);
  const [rows, setRows] = useState<Item[]>(initialRows);
  const [notes, setNotes] = useState<GridCellNote[]>([{ rowKey: 'SKU-00002', columnKey: 'name', text: '最初のメモ' }]);
  const [mounted, setMounted] = useState(true);
  const [status, setStatus] = useState('');
  const [log, setLog] = useState<LogEntry[]>([]);
  const gridRef = useRef<SpreadsheetGridHandle<Item> | null>(null);
  const logRef = useRef<LogEntry[]>([]);

  const push = useCallback((entry: string) => {
    logRef.current.push(entry);
    setLog((prev) => [...prev.slice(-30), entry]);
  }, []);

  const rowsRef = useRef(rows);
  useEffect(() => {
    rowsRef.current = rows;
  }, [rows]);
  const notesRef = useRef(notes);
  useEffect(() => {
    notesRef.current = notes;
  }, [notes]);

  useEffect(() => {
    window.__app = {
      setFlag: (key, on) => setFlags((prev) => ({ ...prev, [key]: on })),
      handle: () => gridRef.current,
      rows: () => rowsRef.current,
      log: logRef.current,
      entry: ENTRY,
      setMounted,
      notes: () => notesRef.current,
      preload: preloadGridFeatures,
    };
  }, []);

  const columns = useMemo(() => makeColumns(flags.conditionalFormat), [flags.conditionalFormat]);

  const onRowsChange = useCallback(
    (next: Item[]) => {
      setRows(next);
      push(`onRowsChange(${next.length})`);
    },
    [push],
  );

  const toggle = (key: FeatureKey) => setFlags((prev) => ({ ...prev, [key]: !prev[key] }));

  const withHandle = (label: string, fn: (h: SpreadsheetGridHandle<Item>) => unknown) => {
    const h = gridRef.current;
    if (!h) {
      setStatus(`${label}: ref は null`);
      return;
    }
    try {
      const result = fn(h);
      Promise.resolve(result).then((value) => setStatus(`${label}: ${JSON.stringify(value)?.slice(0, 300) ?? 'undefined'}`));
    } catch (error) {
      setStatus(`${label}: 例外 ${String(error)}`);
    }
  };

  return (
    <div className="app">
      <div className="toolbar">
        <strong>入口: {ENTRY}</strong>
        {FEATURES.map(([key, label]) => (
          <label key={key}>
            <input type="checkbox" data-feature={key} checked={flags[key]} onChange={() => toggle(key)} /> {label}
          </label>
        ))}
      </div>
      <div className="buttons">
        <button onClick={() => withHandle('openFind', (h) => h.openFind({ query: '工具' }))}>openFind</button>
        <button onClick={() => withHandle('print', (h) => h.print())}>print</button>
        <button onClick={() => withHandle('getChanges', (h) => h.getChanges())}>getChanges</button>
        <button onClick={() => withHandle('setPage(3)', (h) => { h.setPage(3); return h.getPageInfo(); })}>setPage(3)</button>
        <button onClick={() => withHandle('getPageInfo', (h) => h.getPageInfo())}>getPageInfo</button>
        <button onClick={() => withHandle('undo', (h) => h.undo())}>undo</button>
        <button onClick={() => withHandle('getState', (h) => h.getState())}>getState</button>
        <button onClick={() => withHandle('scrollToRow(5000)', (h) => h.scrollToRow(5000))}>scrollToRow(5000)</button>
        <button
          data-testid="preload"
          onPointerEnter={() => {
            preloadGridFeatures(['find', 'pagination', 'totalRow']).then(
              () => push('preload ok'),
              (error: unknown) => push(`preload ng ${String(error)}`),
            );
          }}
          onClick={() => setFlags((prev) => ({ ...prev, find: true, pagination: true, totalRow: true }))}
        >
          検索・ページ送り・合計行を入れる(hover で先読み)
        </button>
        <button onClick={() => setMounted((m) => !m)}>{mounted ? '表を外す' : '表を付け直す'}</button>
        <span data-testid="status">{status}</span>
      </div>
      <div className="grid-area">
        {mounted && (
          <SpreadsheetGrid<Item>
            ref={gridRef}
            rows={rows}
            columns={columns}
            rowKeyGetter={rowKeyGetter}
            onRowsChange={onRowsChange}
            createRow={createRow}
            height="100%"
            enableRangeSelection
            enableColumnFilter
            enableColumnResize
            onActiveCellChange={(cell) => push(`active ${cell ? `${cell.rowKey}/${cell.columnKey}` : 'null'}`)}
            onFiltersChange={(f) => push(`filters ${JSON.stringify(f)}`)}
            onSortChange={(s) => push(`sort ${JSON.stringify(s)}`)}
            find={flags.find ? (flags.findReplace ? { replace: true } : true) : undefined}
            onFindChange={flags.find ? (p) => push(`find ${p.query} ${p.matchCount}`) : undefined}
            pagination={flags.pagination || undefined}
            onPageChange={flags.pagination ? (p) => push(`page ${JSON.stringify(p)}`) : undefined}
            columnGroups={flags.columnGroups ? columnGroups : undefined}
            totalRow={flags.totalRow || undefined}
            fillHandle={flags.fillHandle || undefined}
            enableRowDrag={flags.rowDrag || undefined}
            onRowMove={flags.rowDrag ? (p) => push(`rowMove ${String(p.rowKey)} ${p.fromIndex}->${p.toIndex}`) : undefined}
            enableContextMenu={flags.contextMenu ? 'standard' : undefined}
            trackChanges={flags.trackChanges || undefined}
            onChangesChange={flags.trackChanges ? (s) => push(`changes ${JSON.stringify(s)}`) : undefined}
            cellNotes={flags.cellNotes ? notes : undefined}
            onCellNotesChange={
              flags.cellNotes
                ? (next, change) => {
                    setNotes(next);
                    push(`note ${change.type}`);
                  }
                : undefined
            }
            rangeDecorations={flags.rangeDecorations ? decorations : undefined}
            treeData={flags.treeData ? { getParentKey, column: 'name' } : undefined}
            headerFilters={flags.headerFilters || undefined}
            pinnedTopRows={flags.pinnedRows ? pinnedTop : undefined}
            newRow={flags.newRow || undefined}
            copyFormat={flags.richCopy ? 'rich' : undefined}
            editMode={flags.rowEdit ? 'row' : undefined}
            printShortcut={flags.printShortcut || undefined}
            enableAdvancedFilter={flags.advancedFilter || undefined}
            loading={flags.loadingProp || undefined}
          />
        )}
      </div>
      <div className="status" data-testid="log">
        {log.map((entry, i) => (
          <div key={i}>{entry}</div>
        ))}
      </div>
    </div>
  );
}
