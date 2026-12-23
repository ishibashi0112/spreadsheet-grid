'use client';
import { useRef, useState } from 'react';
import { SpreadsheetGrid, type GridColumn, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid/lazy';
type R = { id: number; name: string };
const columns: GridColumn<R>[] = [{ key: 'name', title: '品名', width: 200, editor: { type: 'text' } }];
export function V() {
  const [rows, setRows] = useState<R[]>(() => Array.from({ length: 30 }, (_, i) => ({ id: i + 1, name: `品目 ${i + 1}` })));
  const ref = useRef<SpreadsheetGridHandle<R>>(null);
  const [out, setOut] = useState('');
  return (<div>
    <button id="save" onClick={() => { const c = ref.current!.getChanges(); setOut(`送る変更 ${c.rowCount} 行 / 空の品名 ${rows.filter((r) => !r.name).length} 件`); }}>保存</button><output id="out">{out}</output>
    <SpreadsheetGrid ref={ref} rows={rows} onRowsChange={setRows} columns={columns} rowKeyGetter={(r) => r.id} height={300} trackChanges validateRow={(r) => (r.name ? undefined : { name: '品名は必須です' })} />
  </div>);
}
