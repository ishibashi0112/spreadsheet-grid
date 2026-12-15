'use client';
// 全部入り(/lite と同じ列・英語)。?v=full | lite0 | lite3
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SpreadsheetGrid, type GridColumn, type GridContextMenuParams, type SpreadsheetGridHandle, type SpreadsheetGridProps } from '@ishibashi0112/spreadsheet-grid';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import { generateDeals, STAGES, type Deal } from '@/lib/deals';
import { LiteStd, LitePlus } from '../litefx/lite-grids';

const columns: GridColumn<Deal>[] = [
  { key: 'id', title: 'ID', width: 90 },
  { key: 'deal', title: 'Deal', width: 180, editor: { type: 'text' } },
  { key: 'company', title: 'Company', width: 170, editor: { type: 'text' } },
  { key: 'stage', title: 'Stage', width: 130, editor: { type: 'select', options: STAGES.map((s) => ({ value: s, label: s })) } },
  { key: 'amount', title: 'Amount', width: 110, align: 'right', editor: { type: 'number', min: 0 } },
  { key: 'closeDate', title: 'Close date', width: 130, editor: { type: 'date' } },
  { key: 'notes', title: 'Notes', width: 180, editor: { type: 'text' } },
];

type Ev = { type: string; payload: unknown };
declare global {
  interface Window { __full?: { grid: () => SpreadsheetGridHandle<Deal> | null; rows: () => Deal[]; events: Ev[] } }
}

export function FullGrid({ variant }: { variant: string }) {
  const ref = useRef<SpreadsheetGridHandle<Deal>>(null);
  const [rows, setRows] = useState<Deal[]>(() => generateDeals(200));
  const events = useRef<Ev[]>([]);
  useEffect(() => {
    window.__full = { grid: () => ref.current, rows: () => rows, events: events.current };
  }, [rows]);
  const onRowsChange = useCallback((next: Deal[]) => {
    events.current.push({ type: 'rowsChange', payload: next.map((r, i) => (r !== rows[i] ? { i, id: r.id, closeDate: r.closeDate, deal: r.deal, company: r.company, amount: r.amount } : null)).filter(Boolean) });
    setRows(next);
  }, [rows]);
  const common: SpreadsheetGridProps<Deal> = {
    ref,
    rows,
    onRowsChange,
    columns,
    rowKeyGetter: (r: Deal) => r.id,
    localeText: localeTextEn,
    height: '100%',
    enableContextMenu: 'standard',
    getContextMenuItems: (params: GridContextMenuParams<Deal>) => {
      events.current.push({ type: 'menu', payload: JSON.parse(JSON.stringify({ target: { type: params.target.type, rowIndex: params.target.rowIndex, col: params.target.type === 'cell' ? params.target.column.key : null }, selection: params.selection, ranges: params.selectionRanges, active: params.activeCell, isTargetSelected: params.isTargetSelected, defaultItems: params.defaultItems })) });
      return params.defaultItems ?? [];
    },
    onCellClick: (p) => events.current.push({ type: 'click', payload: { r: p.rowIndex, c: p.columnKey, ctrl: p.event.ctrlKey } }),
    onActiveCellChange: (c) => events.current.push({ type: 'active', payload: c ? { r: c.rowIndex, c: c.columnKey } : null }),
  };
  useEffect(() => {
    const w = window as unknown as { __keys?: unknown[] };
    w.__keys = [];
    const on = (e: KeyboardEvent) => { (w.__keys as unknown[]).push({ key: e.key, ctrl: e.ctrlKey, shift: e.shiftKey, prevented: e.defaultPrevented }); };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);
  const explicit = variant === 'lite0x';
  const cols = explicit ? columns.map((c) => (c.key === 'closeDate' ? { ...c, editor: { type: 'date' as const, picker: 'calendar' as const } } : c)) : columns;
  const extra = explicit ? { excelShortcuts: true, multiRangeSelection: true } : {};
  const Grid = variant === 'lite0' || variant === 'lite0x' ? LiteStd : variant === 'lite3' ? LitePlus : SpreadsheetGrid;
  const memoKey = useMemo(() => variant, [variant]);
  return (
    <main className="flex h-screen flex-col gap-2 p-4">
      <span data-testid="variant">{memoKey}</span>
      <div className="min-h-0 flex-1">
        <Grid {...common} columns={cols} {...extra} />
      </div>
    </main>
  );
}
