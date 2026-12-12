'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { GridSelection, GridStatePatch, SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid/lite';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import '@ishibashi0112/spreadsheet-grid/style.css';
import '@ishibashi0112/spreadsheet-grid/themes/shadcn.css';
import { InventoryGrid } from './grid-setup';
import { columns } from './columns';
import { fetchInventory, saveInventory } from './lib/fake-server';
import type { StockItem } from './lib/inventory';

type Props = {
  lang: 'en' | 'ja';
  title: string;
  initialState?: Omit<GridStatePatch, 'columns'>;
};

type RangeLike = NonNullable<GridSelection>;

function describe(range: RangeLike): string {
  if (range.type === 'row') return `rows ${range.startRow + 1}–${range.endRow + 1}`;
  if (range.type === 'col') return `cols ${range.startCol}–${range.endCol}`;
  const { start, end } = range.range;
  return `r${start.row + 1}c${start.col}–r${end.row + 1}c${end.col}`;
}

export function InventoryView({ lang, title, initialState }: Props) {
  const gridRef = useRef<SpreadsheetGridHandle<StockItem>>(null);
  const [rows, setRows] = useState<StockItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [rangeText, setRangeText] = useState('');
  const [dark, setDark] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchInventory();
      setRows(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  // デバッグ用(ブラウザのコンソールから触る)
  useEffect(() => {
    const w = window as unknown as Record<string, unknown>;
    w.__grid = gridRef.current;
    w.__rows = rows;
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

  const handleRowsChange = useCallback((next: StockItem[]) => {
    const w = window as unknown as { __rowsChanges?: StockItem[][] };
    (w.__rowsChanges ??= []).push(next);
    setRows(next);
  }, []);

  const save = async () => {
    const grid = gridRef.current;
    if (!grid) return;
    const changes = grid.getChanges();
    if (changes.rows.length === 0) {
      setMessage('Nothing to save');
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      await saveInventory(changes.rows.map((c) => c.row));
      grid.markChangesSaved(changes);
      setMessage(`Saved ${changes.rows.length} rows`);
    } catch (e) {
      setMessage(`Save failed: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setSaving(false);
    }
  };

  const readRanges = () => {
    const ranges = gridRef.current?.getSelectionRanges() ?? [];
    setRangeText(ranges.length === 0 ? '(none)' : ranges.map(describe).join(' | '));
  };

  const selectStockColumns = () => {
    // On hand (col 3) と Reserved (col 4) を別々の範囲で
    gridRef.current?.selectRanges(
      [
        { type: 'col', startCol: 3, endCol: 3 },
        { type: 'col', startCol: 4, endCol: 4 },
      ],
      { scrollIntoView: true },
    );
    gridRef.current?.focus();
  };

  return (
    <main className="mx-auto flex h-dvh max-w-6xl flex-col gap-2 p-2 sm:p-4">
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-lg font-semibold">{title}</h1>
        <button
          type="button"
          className="rounded-md border border-border px-3 py-1 text-sm hover:bg-muted"
          onClick={() => void load()}
          disabled={loading}
        >
          Reload
        </button>
        <button
          type="button"
          className="rounded-md bg-primary px-3 py-1 text-sm text-primary-foreground disabled:opacity-50"
          onClick={() => void save()}
          disabled={saving || loading}
        >
          {saving ? 'Saving…' : 'Save'}
        </button>
        <button
          type="button"
          className="rounded-md border border-border px-3 py-1 text-sm hover:bg-muted"
          onClick={selectStockColumns}
          data-testid="select-stock"
        >
          Select stock columns
        </button>
        <button
          type="button"
          className="rounded-md border border-border px-3 py-1 text-sm hover:bg-muted"
          onClick={readRanges}
          data-testid="read-ranges"
        >
          Read ranges
        </button>
        <button
          type="button"
          className="rounded-md border border-border px-3 py-1 text-sm hover:bg-muted"
          onClick={() => setDark((d) => !d)}
        >
          {dark ? 'Light' : 'Dark'}
        </button>
      </header>
      {error && (
        <p className="rounded-md border border-destructive px-3 py-1 text-sm text-destructive" role="alert">
          Couldn’t load the inventory ({error}).{' '}
          <button type="button" className="underline" onClick={() => void load()}>
            Retry
          </button>
        </p>
      )}
      {message && <p className="text-sm text-muted-foreground" role="status">{message}</p>}
      <p className="text-xs text-muted-foreground" data-testid="range-text">
        {rangeText}
      </p>
      <div className="min-h-0 flex-1">
        <InventoryGrid
          ref={gridRef}
          rows={rows}
          columns={columns}
          onRowsChange={handleRowsChange}
          rowKeyGetter={(row) => row.id}
          height="100%"
          theme="class"
          loading={loading}
          localeText={lang === 'en' ? localeTextEn : undefined}
          initialState={initialState}
          multiRangeSelection
          enableContextMenu="standard"
          fillHandle
          excelShortcuts
          find={{ replace: true }}
          trackChanges
          canEditCell={(_rowIndex, _colIndex, row, column) =>
            !(row.status === 'discontinued' && (column.key === 'onHand' || column.key === 'reserved'))
          }
          globalFilterMatch="both"
          ariaLabel="Inventory"
        />
      </div>
    </main>
  );
}
