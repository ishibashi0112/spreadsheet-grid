import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  SpreadsheetGrid,
  numberFormatter,
  type GridColumn,
  type GridColumnGroup,
  type GridFilterState,
  type GridPrintOptions,
  type GridPrintResult,
  type GridState,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid';
import { ACCOUNTS, DEPTS, STAFF, TAXES, toVoucherTree, withMonthLabels, type Entry } from './data';
import { ROW_COUNT, fetchEntries, saveEntries } from './server';

type Toggles = {
  pagination: boolean;
  rowGroup: boolean;
  tree: boolean;
  spanRows: boolean;
  headerFilters: boolean;
  columnGroups: boolean;
  pinnedTotal: boolean;
  labelRow: boolean;
  conditionalFormat: boolean;
  rowHeight: boolean;
};

const TOGGLE_LABELS: Record<keyof Toggles, string> = {
  pagination: 'ページ送り',
  rowGroup: '部門でグループ',
  tree: '伝票ツリー',
  spanRows: '日付・部門を結合',
  headerFilters: '見出しのフィルター欄',
  columnGroups: '列のグループ',
  pinnedTotal: '固定行と合計行',
  labelRow: '月の区切り',
  conditionalFormat: '条件付き書式',
  rowHeight: '長い摘要は高く',
};

const params = new URLSearchParams(location.search);
const plain = params.has('plain');
const initialToggles: Toggles = {
  pagination: params.has('pagination'),
  rowGroup: params.has('rowGroup'),
  tree: params.has('tree'),
  spanRows: params.has('spanRows'),
  headerFilters: params.has('headerFilters'),
  columnGroups: params.has('columnGroups'),
  pinnedTotal: params.has('pinnedTotal'),
  labelRow: params.has('labelRow'),
  conditionalFormat: params.has('conditionalFormat'),
  rowHeight: params.has('rowHeight'),
};

const yen = numberFormatter();
const rowKeyGetter = (row: Entry) => row.id;
const getRowHeight = (row: Entry) => (row.memo.length > 30 ? 56 : undefined);

const columnGroupDefs: GridColumnGroup[] = [
  { key: 'when', title: '取引', children: ['date', 'dept', 'account'] },
  { key: 'what', title: '内容', children: ['memo', 'amount', 'tax'] },
  { key: 'who', title: '処理', children: ['staff', 'approved'] },
];

const budgetRow: Entry = { id: 'P-budget', date: '', dept: '', account: '', memo: '年間予算', amount: 250_000_000_000, tax: '', staff: '', approved: false };
const lastYearRow: Entry = { id: 'P-last', date: '', dept: '', account: '', memo: '前年実績', amount: 238_000_000_000, tax: '', staff: '', approved: false };

declare global {
  interface Window {
    __af3: {
      grid: SpreadsheetGridHandle<Entry> | null;
      rows: Entry[];
      filterCalls: GridFilterState[];
      stateCalls: GridState[];
      printResults: GridPrintResult[];
      saves: { ok: boolean; count: number; message?: string }[];
    };
  }
}
window.__af3 = { grid: null, rows: [], filterCalls: [], stateCalls: [], printResults: [], saves: [] };

export function App() {
  const gridRef = useRef<SpreadsheetGridHandle<Entry>>(null);
  const [rows, setRows] = useState<Entry[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [toggles, setToggles] = useState<Toggles>(initialToggles);
  const [message, setMessage] = useState('');
  const [filterCount, setFilterCount] = useState(0);
  const [lastFilters, setLastFilters] = useState<GridFilterState | null>(null);
  const [saving, setSaving] = useState(0);
  const [treeRows, setTreeRows] = useState<Entry[] | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setLoadError(null);
    fetchEntries()
      .then((data) => {
        setRows(data);
        window.__af3.rows = data;
      })
      .catch((e: unknown) => setLoadError(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    window.__af3.grid = gridRef.current;
  });

  // 表示する行(モードで変わる)
  const labeledRows = useMemo(() => (rows && toggles.labelRow ? withMonthLabels(rows) : null), [rows, toggles.labelRow]);
  useEffect(() => {
    if (toggles.tree && rows && !treeRows) setTreeRows(toVoucherTree(rows));
  }, [toggles.tree, rows, treeRows]);
  const shownRows = toggles.tree ? treeRows : labeledRows ?? rows;

  const columns = useMemo<GridColumn<Entry>[]>(() => {
    const cf = toggles.conditionalFormat;
    return [
      { key: 'id', title: '明細番号', width: 110, pinned: 'left', filterType: 'text' },
      {
        key: 'date',
        title: '日付',
        width: 120,
        filterType: 'dateSet',
        editor: { type: 'date' },
        spanRows: toggles.spanRows ? true : undefined,
      },
      {
        key: 'dept',
        title: '部門',
        width: 100,
        filterType: 'select',
        editor: { type: 'select', options: DEPTS.map((d) => ({ value: d, label: d })) },
        rowGroup: toggles.rowGroup ? true : undefined,
        spanRows: toggles.spanRows ? ({ rowA, rowB }) => rowA.date === rowB.date && rowA.dept === rowB.dept : undefined,
      },
      {
        key: 'account',
        title: '勘定科目',
        width: 130,
        filterType: 'set',
        editor: { type: 'select', options: ACCOUNTS.map((a) => ({ value: a, label: a })) },
      },
      {
        key: 'memo',
        title: '摘要',
        width: 260,
        filterType: 'text',
        wrapText: toggles.rowHeight ? true : undefined,
      },
      {
        key: 'amount',
        title: '金額',
        width: 130,
        align: 'right',
        filterType: 'number',
        editor: { type: 'number' },
        valueFormatter: yen,
        aggFunc: toggles.rowGroup || toggles.tree || toggles.pinnedTotal || params.has('total') ? 'sum' : undefined,
        conditionalFormat: cf ? { dataBar: {} } : undefined,
      },
      {
        key: 'tax',
        title: '税区分',
        width: 100,
        filterType: 'set',
        editor: { type: 'select', options: TAXES.map((t) => ({ value: t, label: t })) },
        conditionalFormat: cf ? { chips: { '課税10%': 'info', '軽減8%': 'good', 非課税: 'warning', 不課税: 'neutral', 対象外: 'critical' } } : undefined,
      },
      {
        key: 'staff',
        title: '担当',
        width: 120,
        filterType: 'set',
        editor: { type: 'select', options: STAFF.map((s) => ({ value: s, label: s })), search: true },
      },
      {
        key: 'approved',
        title: '承認',
        width: 70,
        editor: { type: 'checkbox' },
        filterType: 'set',
      },
    ];
  }, [toggles.conditionalFormat, toggles.rowGroup, toggles.spanRows, toggles.tree, toggles.pinnedTotal, toggles.rowHeight]);

  const handleRowsChange = useCallback(
    (next: Entry[]) => {
      if (toggles.tree) {
        setTreeRows(next);
        return;
      }
      const prev = shownRows ?? [];
      const changed: Entry[] = [];
      const n = Math.min(prev.length, next.length);
      for (let i = 0; i < n; i += 1) if (prev[i] !== next[i] && next[i].kind !== 'label') changed.push(next[i]);
      const data = toggles.labelRow ? next.filter((r) => r.kind !== 'label') : next;
      setRows(data);
      window.__af3.rows = data;
      if (changed.length === 0) return;
      setSaving((s) => s + 1);
      saveEntries(changed)
        .then(({ saved }) => {
          window.__af3.saves.push({ ok: true, count: saved });
          setMessage(`${saved} 件を保存しました`);
        })
        .catch((e: unknown) => {
          const msg = e instanceof Error ? e.message : String(e);
          window.__af3.saves.push({ ok: false, count: changed.length, message: msg });
          setMessage(`保存できませんでした: ${msg}(もう一度編集してください)`);
        })
        .finally(() => setSaving((s) => s - 1));
    },
    [shownRows, toggles.labelRow, toggles.tree],
  );

  const print = async (options?: GridPrintOptions) => {
    const result = await gridRef.current?.print({ title: '取引明細', ...options });
    if (!result) return;
    window.__af3.printResults.push(result);
    setMessage(`印刷: ${result.status}(${result.rowCount.toLocaleString()} 行)`);
  };

  const onFiltersChange = useCallback((filters: GridFilterState) => {
    window.__af3.filterCalls.push(filters);
    setFilterCount((c) => c + 1);
    setLastFilters(filters);
  }, []);
  const onStateChange = useCallback((state: GridState) => {
    window.__af3.stateCalls.push(state);
  }, []);

  return (
    <div className="flex h-screen flex-col bg-slate-50 text-slate-900">
      <header className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-white px-4 py-2">
        <h1 className="text-lg font-bold">取引明細</h1>
        <span className="text-sm text-slate-500">{ROW_COUNT.toLocaleString()} 行</span>
        {loading && <span className="text-sm text-blue-600">読み込み中…</span>}
        {saving > 0 && <span className="text-sm text-amber-600">保存中…</span>}
        <span className="text-sm text-slate-700" role="status" data-testid="message">
          {message}
        </span>
        <div className="ml-auto flex flex-wrap gap-2">
          <button
            type="button"
            className="rounded border border-slate-300 bg-white px-2 py-1 text-sm hover:bg-slate-100"
            onClick={() => gridRef.current?.openAdvancedFilter()}
          >
            詳細フィルター
          </button>
          <button type="button" className="rounded bg-blue-600 px-2 py-1 text-sm text-white hover:bg-blue-700" onClick={() => void print()}>
            印刷
          </button>
          <button type="button" className="rounded border border-slate-300 bg-white px-2 py-1 text-sm" onClick={() => void print({ scope: 'selection' })}>
            選んだ範囲を印刷
          </button>
          <button type="button" className="rounded border border-slate-300 bg-white px-2 py-1 text-sm" onClick={() => void print({ scope: 'page' })}>
            このページを印刷
          </button>
          <button
            type="button"
            className="rounded border border-slate-300 bg-white px-2 py-1 text-sm"
            onClick={() => void print({ orientation: 'landscape', summary: false })}
          >
            横向き(要約なし)
          </button>
        </div>
      </header>
      <div className="flex flex-wrap gap-x-4 gap-y-1 border-b border-slate-200 bg-white px-4 py-1 text-sm">
        {(Object.keys(TOGGLE_LABELS) as (keyof Toggles)[]).map((key) => (
          <label key={key} className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={toggles[key]}
              onChange={(e) => setToggles((t) => ({ ...t, [key]: e.target.checked }))}
            />
            {TOGGLE_LABELS[key]}
          </label>
        ))}
        <span className="ml-auto text-slate-500" data-testid="filter-count">
          絞り込みの通知 {filterCount} 回{lastFilters?.advancedFilter ? '(詳細あり)' : ''}
        </span>
      </div>
      <main className="min-h-0 flex-1 p-2">
        {loadError && (
          <div className="mb-2 flex items-center gap-2 rounded border border-red-300 bg-red-50 p-2 text-sm text-red-700">
            {loadError}
            <button type="button" className="rounded border border-red-300 bg-white px-2 py-0.5" onClick={load}>
              再読み込み
            </button>
          </div>
        )}
        {shownRows && (
          <SpreadsheetGrid<Entry>
            ref={gridRef}
            rows={shownRows}
            onRowsChange={handleRowsChange}
            columns={columns}
            rowKeyGetter={rowKeyGetter}
            height="100%"
            enableAdvancedFilter={!plain}
            showFilterChipBar
            printShortcut={!plain}
            enableRangeSelection
            onFiltersChange={onFiltersChange}
            onStateChange={onStateChange}
            pagination={toggles.pagination ? { pageSize: 100 } : undefined}
            treeData={toggles.tree ? { getParentKey: (row) => row.parentId ?? null, column: 'memo' } : undefined}
            headerFilters={toggles.headerFilters || undefined}
            columnGroups={toggles.columnGroups ? columnGroupDefs : undefined}
            pinnedTopRows={toggles.pinnedTotal ? [budgetRow] : undefined}
            pinnedBottomRows={toggles.pinnedTotal ? [lastYearRow] : undefined}
            totalRow={toggles.pinnedTotal || params.has('total') || undefined}
            labelRow={
              toggles.labelRow
                ? { isLabelRow: (row) => row.kind === 'label', getLabel: (row) => row.label ?? '', sticky: true }
                : undefined
            }
            getRowHeight={toggles.rowHeight ? getRowHeight : undefined}
          />
        )}
      </main>
    </div>
  );
}
