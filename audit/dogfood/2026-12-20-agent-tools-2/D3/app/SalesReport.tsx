'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  SpreadsheetGrid,
  numberFormatter,
  type GridColumn,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid';
import {
  registerGridAgentTools,
  useGridAgentTools,
  type GridAgentToolCall,
} from '@ishibashi0112/spreadsheet-grid/ai';
import { PRODUCTS, REGIONS, REPS, type Sale } from '@/lib/data';

export type ReportConfig = 'a' | 'b' | 'c' | 'd';

const regionLabel = new Map<string, string>(REGIONS.map((o) => [o.value, o.label]));
const yen = numberFormatter({ maximumFractionDigits: 0 });

// 設定 a: 地域 → 都道府県でまとめる。原価(cost)を AI に見せない
// 設定 b: 地域 → 担当者(rep)でまとめる。担当者と原価を AI に見せない
// 設定 c: a と同じで、地域の見出しを値(コード)のまま出す(groupLabel なし)
// 設定 d: 担当者(AI に見せない)→ 地域の順でまとめる(上の段が見せない列)
const buildColumns = (config: ReportConfig): GridColumn<Sale>[] => {
  const list = buildColumnList(config);
  if (config !== 'd') return list;
  // 階層は columns の並び順なので、担当者を地域より前へ
  const rep = list.find((c) => c.key === 'rep');
  return rep ? [rep, ...list.filter((c) => c !== rep)] : list;
};

const buildColumnList = (config: ReportConfig): GridColumn<Sale>[] => [
  { key: 'id', title: '伝票', width: 80, pinned: 'left', filterType: 'number' },
  {
    key: 'region',
    title: '地域',
    width: 100,
    rowGroup: true,
    editable: true,
    editor: { type: 'select', options: REGIONS.map((o) => ({ value: o.value, label: o.label })), clipboard: 'label' },
    valueFormatter: ({ value }) => regionLabel.get(String(value)) ?? String(value ?? ''),
    ...(config === 'c' ? {} : { groupLabel: 'formatted' as const }),
    filterType: 'select',
  },
  { key: 'prefecture', title: '都道府県', width: 100, rowGroup: config === 'a' || config === 'c', filterType: 'text', editable: true, editor: { type: 'text' } },
  { key: 'rep', title: '担当者', width: 90, rowGroup: config === 'b' || config === 'd', filterType: 'select', editable: true, editor: { type: 'select', options: REPS.map((r) => ({ value: r, label: r })) } },
  { key: 'date', title: '売上日', width: 120, filterType: 'date', editable: true, editor: { type: 'date', picker: 'native' } },
  { key: 'store', title: '店舗', width: 120, filterType: 'text' },
  {
    key: 'product',
    title: '商品',
    width: 120,
    filterType: 'select',
    editable: true,
    editor: { type: 'select', options: PRODUCTS.map((p) => ({ value: p, label: p })) },
  },
  { key: 'qty', title: '数量', width: 90, align: 'right', aggFunc: 'sum', filterType: 'number', editable: true, editor: { type: 'number', min: 0, integer: true } },
  { key: 'amount', title: '金額', width: 120, align: 'right', aggFunc: 'sum', filterType: 'number', valueFormatter: yen, editable: true, editor: { type: 'number', min: 0 } },
  { key: 'cost', title: '原価', width: 120, align: 'right', aggFunc: 'sum', filterType: 'number', valueFormatter: yen, editable: true, editor: { type: 'number', min: 0 } },
  { key: 'note', title: 'メモ', width: 200, filterType: 'text', editable: true, editor: { type: 'text' } },
];

const rowKeyGetter = (row: Sale) => row.id;

declare global {
  interface Window {
    agentTools?: unknown;
    gridHandle?: unknown;
    toolLog?: GridAgentToolCall[];
    registerAgent?: () => Promise<boolean>;
    abortAgent?: () => void;
    registerResults?: boolean[];
    rowsChangeCount?: number;
  }
}

export function SalesReport({ initialRows, config, webmcp }: { initialRows: Sale[]; config: ReportConfig; webmcp: boolean }) {
  const [rows, setRows] = useState(initialRows);
  const gridRef = useRef<SpreadsheetGridHandle<Sale>>(null);
  const columns = useMemo(() => buildColumns(config), [config]);
  const [lastCall, setLastCall] = useState<string>('');
  const columnHints = useMemo<Record<string, string | false>>(
    () => (config === 'b' || config === 'd' ? { cost: false, rep: false, amount: '円・税込' } : { cost: false, amount: '円・税込' }),
    [config],
  );

  const agentTools = useGridAgentTools({
    grid: gridRef,
    columns,
    name: 'sales',
    description: '支店ごとの売上の表(地域 → 都道府県でまとめる)',
    columnHints,
    readRows: true,
    editCells: true,
    onToolCall: (call) => {
      (window.toolLog ??= []).push(call);
      setLastCall(`${call.name}: ${call.output.ok ? 'ok' : 'NG'}`);
    },
  });

  useEffect(() => {
    window.agentTools = agentTools;
    window.gridHandle = gridRef.current;
  }, [agentTools]);

  // WebMCP(?webmcp=1 のときだけ。Playwright が document.modelContext の見立てを先に入れる)
  useEffect(() => {
    if (!webmcp) return undefined;
    let controller = new AbortController();
    window.registerResults = [];
    const register = async () => {
      const result = await registerGridAgentTools(agentTools, { signal: controller.signal });
      window.registerResults?.push(result);
      return result;
    };
    window.registerAgent = () => {
      controller = new AbortController();
      return register();
    };
    window.abortAgent = () => controller.abort();
    void register();
    return () => controller.abort();
  }, [agentTools, webmcp]);

  return (
    <div>
      <p data-testid="last-call" style={{ fontSize: 12, color: '#555', minHeight: 18 }}>
        {lastCall}
      </p>
      <SpreadsheetGrid
        ref={gridRef}
        rows={rows}
        onRowsChange={(next) => {
          window.rowsChangeCount = (window.rowsChangeCount ?? 0) + 1;
          setRows(next);
        }}
        columns={columns}
        rowKeyGetter={rowKeyGetter}
        height={560}
        enableColumnFilter
        enableGlobalFilter
        trackChanges
        detailRow={{
          height: 120,
          render: ({ row, collapse }) => (
            <div data-testid={`detail-${row.id}`} style={{ padding: 8, fontSize: 13 }}>
              <strong>伝票 {row.id}</strong>({row.store} / {row.rep})<br />
              {row.product} × {row.qty} = {row.amount.toLocaleString()} 円(原価 {row.cost.toLocaleString()} 円)
              <br />
              <button type="button" onClick={collapse}>
                閉じる
              </button>
            </div>
          ),
        }}
      />
    </div>
  );
}