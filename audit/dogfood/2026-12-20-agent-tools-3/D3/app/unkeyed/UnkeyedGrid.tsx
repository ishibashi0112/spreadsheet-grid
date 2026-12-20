'use client';

import { useMemo, useRef, useState } from 'react';
import { SpreadsheetGrid, type GridCellNote, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid';
import { useGridAgentTools } from '@ishibashi0112/spreadsheet-grid/ai';
import type { Sale } from '@/lib/data';
import { blankSale, buildColumns } from '@/lib/columns';
import { ConfirmPanel, agentConfirm, logNotesChange, logRowsChange, logToolCall, useExposeAgent } from '@/lib/harness';

// rowKeyGetter を書かない表(行のキーは位置)。メモの props も渡す(rowKeyGetter が無いので効かないはず)
export function UnkeyedGrid({ initialRows, delay }: { initialRows: Sale[]; delay: number }) {
  const [rows, setRows] = useState(initialRows);
  const [notes, setNotes] = useState<GridCellNote[]>([{ rowKey: 0, columnKey: 'product', text: '位置 0 のメモ' }]);
  const nextId = useRef(initialRows.length + 1);
  const gridRef = useRef<SpreadsheetGridHandle<Sale>>(null);
  const columns = useMemo(() => buildColumns(false), []);
  const agentTools = useGridAgentTools({
    grid: gridRef,
    columns,
    name: 'unkeyed',
    description: '行のキーの無い売上の表',
    readRows: true,
    editCells: true,
    editNotes: true,
    addRows: true,
    deleteRows: true,
    confirm: agentConfirm,
    onToolCall: logToolCall,
  });
  useExposeAgent(agentTools, gridRef);
  return (
    <div>
      <ConfirmPanel />
      <p data-testid="counts" style={{ fontSize: 12 }}>
        行 {rows.length} / メモ {notes.length}
      </p>
      <SpreadsheetGrid
        ref={gridRef}
        rows={rows}
        onRowsChange={(next) => {
          logRowsChange(next, (row) => row.id);
          // ?delay=ms のときは保存してから表に入れる(行を遅れて渡す)
          if (delay > 0) window.setTimeout(() => setRows(next), delay);
          else setRows(next);
        }}
        createRow={() => {
          window.createRowCount = (window.createRowCount ?? 0) + 1;
          const id = nextId.current;
          nextId.current += 1;
          return blankSale(id);
        }}
        columns={columns}
        height={420}
        enableContextMenu="standard"
        cellNotes={notes}
        onCellNotesChange={(next, change) => {
          logNotesChange(next, change);
          setNotes(next);
        }}
      />
    </div>
  );
}