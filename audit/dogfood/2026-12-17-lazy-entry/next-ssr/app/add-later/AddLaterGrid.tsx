'use client';

import { useEffect, useRef, useState } from 'react';
import {
  SpreadsheetGrid,
  type GridColumn,
  type GridColumnGroup,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid/lazy';
import type { Item } from '@/lib/data';
import { logEvent } from '@/lib/events';

const columns: GridColumn<Item>[] = [
  { key: 'id', title: 'ID', width: 80, pinned: 'left' },
  { key: 'name', title: '品名', width: 160, editor: { type: 'text' }, filterType: 'text' },
  { key: 'category', title: '分類', width: 120, editor: { type: 'select', options: ['文具', '家具', '電機', '食品'].map((v) => ({ value: v, label: v })) } },
  { key: 'qty', title: '数量', width: 100, editor: { type: 'number' }, aggFunc: 'sum' },
  { key: 'price', title: '単価', width: 120, editor: { type: 'number' }, aggFunc: 'avg' },
  { key: 'updated', title: '更新日', width: 140, editor: { type: 'date', picker: 'native' } },
];

const columnGroups: GridColumnGroup[] = [{ key: 'num', title: '数値', children: ['qty', 'price'] }];
const rowKeyGetter = (row: Item) => row.id;

type Toggles = { find: boolean; totalRow: boolean; pagination: boolean; columnGroups: boolean; trackChanges: boolean };

export function AddLaterGrid({ initialRows }: { initialRows: Item[] }) {
  const [rows, setRows] = useState(initialRows);
  const [on, setOn] = useState<Toggles>({ find: false, totalRow: false, pagination: false, columnGroups: false, trackChanges: false });
  const gridRef = useRef<SpreadsheetGridHandle<Item>>(null);

  useEffect(() => {
    logEvent(`add-later:effect ref=${gridRef.current ? 'handle' : 'null'}`);
  }, []);

  const toggle = (key: keyof Toggles) => setOn((prev) => ({ ...prev, [key]: !prev[key] }));

  return (
    <div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
        {(Object.keys(on) as (keyof Toggles)[]).map((key) => (
          <label key={key}>
            <input type="checkbox" data-toggle={key} checked={on[key]} onChange={() => toggle(key)} /> {key}
          </label>
        ))}
        <button
          type="button"
          id="read-state"
          onClick={() => {
            const h = gridRef.current;
            logEvent(`add-later:state ${h ? JSON.stringify({ active: h.getActiveCell(), selection: h.getSelection(), scroll: h.getScrollPosition(), canUndo: h.canUndo() }) : 'null'}`);
          }}
        >
          状態を記録
        </button>
      </div>
      <SpreadsheetGrid
        ref={gridRef}
        rows={rows}
        onRowsChange={setRows}
        columns={columns}
        rowKeyGetter={rowKeyGetter}
        height={420}
        find={on.find}
        totalRow={on.totalRow}
        pagination={on.pagination ? { pageSize: 50 } : undefined}
        columnGroups={on.columnGroups ? columnGroups : undefined}
        trackChanges={on.trackChanges}
        onActiveCellChange={(p) => logEvent(`add-later:active ${p ? `${p.rowKey}/${p.columnKey}` : 'null'}`)}
      />
    </div>
  );
}
