import { useEffect, useRef, useState } from 'react';
import { SpreadsheetGrid, type GridColumn, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid';
import { useGridAgentTools } from '@ishibashi0112/spreadsheet-grid/ai';
import { OWNER_OPTIONS, PEOPLE, type Person } from './data';
import * as slots from './slots';

export type Task = { id: string; parentId: string | null; name: string; owner: Person | null; start: string | null; end: string | null; cost: number | null };
const create = (): Task[] => {
  const out: Task[] = [];
  for (let p = 1; p <= 4; p++) {
    out.push({ id: `P${p}`, parentId: null, name: `工程 ${p}`, owner: PEOPLE[p]!, start: null, end: null, cost: null });
    for (let t = 1; t <= 3; t++) {
      out.push({ id: `P${p}-${t}`, parentId: `P${p}`, name: `作業 ${p}-${t}`, owner: PEOPLE[(p + t) % 5]!, start: `2026-12-0${t}`, end: `2026-12-1${t}`, cost: p * t * 100 });
      if (t === 1) out.push({ id: `P${p}-1a`, parentId: `P${p}-1`, name: `細目 ${p}-1a`, owner: null, start: '2026-12-01', end: '2026-12-02', cost: 50 });
    }
  }
  return out;
};
const columns: GridColumn<Task>[] = [
  { key: 'name', title: '名前', width: 240, editable: true, filterType: 'text' },
  {
    key: 'owner', title: '担当', width: 140, editable: true, editor: { type: 'select', options: OWNER_OPTIONS, clipboard: 'label' }, filterType: 'set', filterOptions: OWNER_OPTIONS,
    getValue: (row) => String(row.owner?.id ?? ''),
    setValue: (row, value) => {
      if (value === '' || value == null) return { ...row, owner: null };
      const owner = PEOPLE.find((p) => p.id === value);
      return owner ? { ...row, owner } : row;
    },
    valueFormatter: ({ value }) => PEOPLE.find((p) => p.id === value)?.name ?? '',
  },
  { key: 'start', title: '開始', width: 130, editable: true, editor: { type: 'date' }, filterType: 'dateSet' },
  { key: 'end', title: '終了', width: 130, editable: true, editor: { type: 'date' }, filterType: 'dateSet' },
  { key: 'cost', title: '費用', width: 110, align: 'right', editable: true, editor: { type: 'number', min: 0 }, aggFunc: 'sum' },
];

export function Plan() {
  const [rows, setRowsState] = useState(create);
  const [flat, setFlat] = useState(false);
  const gridRef = useRef<SpreadsheetGridHandle<Task>>(null);
  const events = useRef<{ type: string; data: unknown }[]>([]);
  const push = (type: string, data: unknown) => { events.current.push({ type, data }); };
  const agentTools = useGridAgentTools({ grid: gridRef, columns, name: 'plan', readRows: true, editCells: true, addRows: true, deleteRows: true });
  useEffect(() => { Object.assign(window, { __plan: { grid: gridRef, rows, agentTools, events: events.current } }); });
  return (
    <section className="flex flex-col gap-2">
      <div className="flex gap-2">
        <button type="button" className="rounded border px-2" onClick={() => { if (gridRef.current?.stopRowEdit()) push('save', gridRef.current.getChanges()); }}>保存</button>
        <button type="button" className="rounded border px-2" onClick={() => gridRef.current?.collapseAllTreeRows()}>すべて閉じる</button>
        <button type="button" className="rounded border px-2" onClick={() => gridRef.current?.expandAllTreeRows()}>すべて開く</button>
        <label><input type="checkbox" checked={flat} onChange={(e) => setFlat(e.target.checked)} /> 平ら</label>
      </div>
      <SpreadsheetGrid
        ref={gridRef}
        className="deals plan bg-white dark:bg-slate-900"
        theme="class"
        height={480}
        rows={rows}
        onRowsChange={(next) => { push('rows', next); setRowsState(next); }}
        columns={columns}
        rowKeyGetter={(row) => row.id}
        {...(flat ? {} : { treeData: { getParentKey: (row: Task) => row.parentId, column: 'name' } })}
        createRow={() => ({ id: crypto.randomUUID(), parentId: null, name: '', owner: null, start: null, end: null, cost: null })}
        editMode="row"
        validateRow={(row) => {
          if (!row.name) return { name: '名前は必須です' };
          if (row.start && row.end && row.end < row.start) return '終わりは始まりより後にします';
          return undefined;
        }}
        onRowEditStart={(p) => push('editStart', p)}
        onRowEditStop={(p) => push('editStop', p)}
        trackChanges={{ rows: true }}
        enableContextMenu="standard"
        enableColumnFilter
        enableColumnMenu
        fillHandle
        find={{ replace: true }}
        renderCalendarDay={slots.renderCalendarDay}
        renderOption={slots.renderOption}
        renderFindBar={slots.renderFindBar}
        renderMenuItem={slots.renderMenuItem}
        optionHeight={32}
        totalRow
      />
    </section>
  );
}
