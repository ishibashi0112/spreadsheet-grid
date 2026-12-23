'use client';
// ドキュメント(Next.js と SSR)の形そのまま。date のエディタは既定(カレンダー)
import { useEffect, useRef, useState } from 'react';
import { SpreadsheetGrid, type GridColumn, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid/lazy';
import type { Item } from '@/lib/data';
import { logEvent } from '@/lib/events';

const columns: GridColumn<Item>[] = [
  { key: 'name', title: '品名', width: 200, pinned: 'left' },
  { key: 'qty', title: '数量', width: 100, editor: { type: 'number' } },
  { key: 'price', title: '金額', width: 140, valueFormatter: ({ value }) => `${Number(value).toLocaleString()} 円` },
  { key: 'updated', title: '更新日', width: 140, editor: { type: 'date' } },
];

export function OrdersGrid({ initialRows }: { initialRows: Item[] }) {
  const [rows, setRows] = useState(initialRows);
  const ref = useRef<SpreadsheetGridHandle<Item>>(null);
  useEffect(() => {
    // URL の #行 へ移る、など「開いた直後に 1 回だけ」の処理
    logEvent(`orders:effect ref=${ref.current ? 'handle' : 'null'}`);
    ref.current?.revealRow('I150', { columnKey: 'qty' });
  }, []);
  return <SpreadsheetGrid ref={ref} rows={rows} onRowsChange={setRows} columns={columns} rowKeyGetter={(row) => row.id} />;
}
