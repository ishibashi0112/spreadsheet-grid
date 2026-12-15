'use client';
// 社内の共通部品(行の型を受ける汎用の包み・列の作り方)。1.x の書き方のまま。
import { useRef } from 'react';
import {
  SpreadsheetGrid,
  type GridColumn,
  type GridContextMenuParams,
  type SpreadsheetGridHandle,
  type SpreadsheetGridProps,
  type CellRenderContext,
} from '@ishibashi0112/spreadsheet-grid';

export function DataTable<T extends object>(props: SpreadsheetGridProps<T> & { caption: string }) {
  const { caption, ...rest } = props;
  return (
    <section className="flex h-full flex-col gap-1">
      <h2 className="text-sm font-semibold">{caption}</h2>
      <div className="min-h-0 flex-1">
        <SpreadsheetGrid {...rest} />
      </div>
    </section>
  );
}

export function textColumn<T extends object>(key: Extract<keyof T, string>, title: string, width = 140): GridColumn<T> {
  return { key, title, width, filterType: 'text', editor: { type: 'text' } };
}

export function dateColumn<T extends object>(key: Extract<keyof T, string>, title: string): GridColumn<T> {
  return { key, title, width: 130, filterType: 'date', editor: { type: 'date' } };
}

export function useGridHandle<T extends object>() {
  return useRef<SpreadsheetGridHandle<T>>(null);
}

export function describeMenu<T extends object>(params: GridContextMenuParams<T>): string {
  const t = params.target;
  const where = t.type === 'cell' ? `${t.column.key}@${t.rowIndex}` : `row@${t.rowIndex}`;
  return `${where} selected=${params.isTargetSelected} ranges=${(params.selectionRanges ?? []).length} revert=${(params.revertItems ?? []).length}`;
}

export function boldIfEmpty<T extends object>(ctx: CellRenderContext<T>) {
  return ctx.value == null || ctx.value === '' ? '—' : String(ctx.value);
}
