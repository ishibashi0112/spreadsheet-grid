'use client';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
// どの表にも使うツールバー(行の型を気にしない書き方)
import type { RefObject } from 'react';
import type { GridColumn, SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid';
import { useGridAgentTools } from '@ishibashi0112/spreadsheet-grid/ai';

export function GridToolbar({ grid }: { grid: RefObject<SpreadsheetGridHandle<any> | null> }) {
  return (
    <button type="button" onClick={() => grid.current?.undo()}>
      Undo
    </button>
  );
}

export const commonDefaults: Partial<GridColumn<object>> = { width: 120, filterType: 'text' };

export function withDefaults<T extends object>(cols: GridColumn<T>[]): GridColumn<T>[] {
  return cols.map((c) => ({ ...(commonDefaults as Partial<GridColumn<T>>), ...c }));
}

export function useTools<T extends object>(grid: RefObject<SpreadsheetGridHandle<T> | null>, columns: GridColumn<T>[]) {
  return useGridAgentTools({ grid, columns, name: 'x', description: 'y' });
}
