'use client';

import { useEffect, useRef, useState } from 'react';
import { SpreadsheetGrid, type GridColumn, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid/lazy';
import type { Item } from '@/lib/data';
import { logEvent } from '@/lib/events';

const columns: GridColumn<Item>[] = [
  { key: 'id', title: 'ID', width: 80, pinned: 'left' },
  { key: 'name', title: '品名', width: 160, editor: { type: 'text' }, filterType: 'text' },
  { key: 'category', title: '分類', width: 120, editor: { type: 'select', options: ['文具', '家具', '電機', '食品'].map((v) => ({ value: v, label: v })) }, filterType: 'select' },
  { key: 'qty', title: '数量', width: 100, editor: { type: 'number' }, filterType: 'number' },
  { key: 'price', title: '単価', width: 120, editor: { type: 'number' }, valueFormatter: ({ value }) => `${Number(value).toLocaleString()} 円` },
  { key: 'updated', title: '更新日', width: 140, editor: { type: 'date', picker: 'native' } },
];

const rowKeyGetter = (row: Item) => row.id;

export function PlainGrid({ initialRows }: { initialRows: Item[] }) {
  const [rows, setRows] = useState(initialRows);
  const gridRef = useRef<SpreadsheetGridHandle<Item>>(null);

  // 全部入りと同じ書き方: マウントした直後の effect でハンドルを使う
  useEffect(() => {
    const handle = gridRef.current;
    logEvent(`plain:effect ref=${handle ? 'handle' : 'null'}`);
    handle?.selectCell(0, 1);
  }, []);

  return (
    <SpreadsheetGrid
      ref={gridRef}
      rows={rows}
      onRowsChange={setRows}
      columns={columns}
      rowKeyGetter={rowKeyGetter}
      height={400}
      enableColumnFilter
      enableGlobalFilter
    />
  );
}
