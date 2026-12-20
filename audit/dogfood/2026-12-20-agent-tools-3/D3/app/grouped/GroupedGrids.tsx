'use client';

import { useMemo, useRef, useState } from 'react';
import { SpreadsheetGrid, type GridCellNote, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid';
import { useGridAgentTools } from '@ishibashi0112/spreadsheet-grid/ai';
import type { Sale } from '@/lib/data';
import { blankSale, buildColumns, initialNotes } from '@/lib/columns';
import { ConfirmPanel, agentConfirm, logNotesChange, logRowsChange, logToolCall, useExposeAgent } from '@/lib/harness';

const rowKeyGetter = (row: Sale) => row.id;

// 地域でまとめた表(行は足せない・消せる)
function GroupedGrid({ initialRows }: { initialRows: Sale[] }) {
  const [rows, setRows] = useState(initialRows);
  const [notes, setNotes] = useState<GridCellNote[]>(initialNotes);
  const nextId = useRef(initialRows.length + 1);
  const gridRef = useRef<SpreadsheetGridHandle<Sale>>(null);
  const columns = useMemo(() => buildColumns(true), []);
  const agentTools = useGridAgentTools({
    grid: gridRef,
    columns,
    name: 'grouped',
    description: '地域でまとめた売上の表',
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
    <section>
      <h2 style={{ fontSize: 16 }}>地域でまとめた表</h2>
      <p data-testid="grouped-counts" style={{ fontSize: 12 }}>
        行 {rows.length} / メモ {notes.length}
      </p>
      <SpreadsheetGrid
        ref={gridRef}
        rows={rows}
        onRowsChange={(next) => {
          logRowsChange(next, rowKeyGetter);
          setRows(next);
        }}
        createRow={() => {
          window.createRowCount = (window.createRowCount ?? 0) + 1;
          const id = nextId.current;
          nextId.current += 1;
          return blankSale(id);
        }}
        columns={columns}
        rowKeyGetter={rowKeyGetter}
        height={360}
        enableColumnFilter
        enableContextMenu="standard"
        cellNotes={notes}
        onCellNotesChange={(next, change) => {
          logNotesChange(next, change);
          setNotes(next);
        }}
      />
    </section>
  );
}

// 展開行のある表(まとめない)
function DetailGrid({ initialRows }: { initialRows: Sale[] }) {
  const [rows, setRows] = useState(initialRows);
  const [notes, setNotes] = useState<GridCellNote[]>(initialNotes);
  const nextId = useRef(initialRows.length + 1);
  const gridRef = useRef<SpreadsheetGridHandle<Sale>>(null);
  const columns = useMemo(() => buildColumns(false), []);
  const agentTools = useGridAgentTools({
    grid: gridRef,
    columns,
    name: 'detail',
    description: '展開行のある売上の表',
    readRows: true,
    editCells: true,
    editNotes: true,
    addRows: true,
    deleteRows: true,
    confirm: agentConfirm,
    onToolCall: logToolCall,
  });
  useExposeAgent(agentTools, gridRef, 'detail');
  return (
    <section>
      <h2 style={{ fontSize: 16 }}>展開行のある表</h2>
      <p data-testid="detail-counts" style={{ fontSize: 12 }}>
        行 {rows.length} / メモ {notes.length}
      </p>
      <SpreadsheetGrid
        ref={gridRef}
        rows={rows}
        onRowsChange={(next) => {
          logRowsChange(next, rowKeyGetter);
          setRows(next);
        }}
        createRow={() => {
          window.createRowCount = (window.createRowCount ?? 0) + 1;
          const id = nextId.current;
          nextId.current += 1;
          return blankSale(id);
        }}
        columns={columns}
        rowKeyGetter={rowKeyGetter}
        height={360}
        enableContextMenu="standard"
        cellNotes={notes}
        onCellNotesChange={(next, change) => {
          logNotesChange(next, change);
          setNotes(next);
        }}
        detailRow={{
          height: 90,
          render: ({ row, collapse }) => (
            <div data-testid={`detail-${row.id}`} style={{ padding: 8, fontSize: 13 }}>
              伝票 {row.id}:{row.store} / {row.product} × {row.qty}
              <button type="button" onClick={collapse} style={{ marginLeft: 8 }}>
                閉じる
              </button>
            </div>
          ),
        }}
      />
    </section>
  );
}

export function GroupedGrids({ groupedRows, detailRows }: { groupedRows: Sale[]; detailRows: Sale[] }) {
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <ConfirmPanel />
      <GroupedGrid initialRows={groupedRows} />
      <DetailGrid initialRows={detailRows} />
    </div>
  );
}