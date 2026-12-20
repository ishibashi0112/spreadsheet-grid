'use client';

import { useMemo, useRef, useState } from 'react';
import {
  cellNotesFeature,
  changeTrackingFeature,
  contextMenuFeature,
  createSpreadsheetGrid,
  exportFeature,
  filteringFeature,
  standardContextMenuFeature,
  type GridCellNote,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid/lite';
import { useGridAgentTools } from '@ishibashi0112/spreadsheet-grid/ai';
import type { Sale } from '@/lib/data';
import { blankSale, buildColumns, initialNotes } from '@/lib/columns';
import { ConfirmPanel, agentConfirm, logNotesChange, logRowsChange, logToolCall, useExposeAgent } from '@/lib/harness';

// メモと標準の右クリックと変更の追跡を入れた表
const Grid = createSpreadsheetGrid({
  features: {
    filtering: filteringFeature,
    export: exportFeature,
    cellNotes: cellNotesFeature,
    contextMenu: contextMenuFeature,
    standardContextMenu: standardContextMenuFeature,
    changeTracking: changeTrackingFeature,
  },
});

const rowKeyGetter = (row: Sale) => row.id;

export function LiteNotesGrid({
  initialRows,
  readOnly,
  noNotesHandler,
  delay,
}: {
  initialRows: Sale[];
  readOnly: boolean;
  noNotesHandler: boolean;
  delay: number;
}) {
  const [rows, setRows] = useState(initialRows);
  const [notes, setNotes] = useState<GridCellNote[]>(initialNotes);
  const nextId = useRef(initialRows.length + 1);
  const gridRef = useRef<SpreadsheetGridHandle<Sale>>(null);
  const columns = useMemo(() => buildColumns(false), []);
  const agentTools = useGridAgentTools({
    grid: gridRef,
    columns,
    name: 'notes',
    description: '/lite の売上の表(メモあり)',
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
      <Grid
        ref={gridRef}
        rows={rows}
        onRowsChange={(next) => {
          logRowsChange(next, rowKeyGetter);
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
        rowKeyGetter={rowKeyGetter}
        height={420}
        readOnly={readOnly}
        enableColumnFilter
        enableGlobalFilter
        enableContextMenu="standard"
        trackChanges={{ rows: true }}
        cellNotes={notes}
        // ?nohandler=1 のときはメモを見るだけ(onCellNotesChange なし)
        {...(noNotesHandler
          ? {}
          : {
              onCellNotesChange: (next: GridCellNote[], change: Parameters<typeof logNotesChange>[1]) => {
                logNotesChange(next, change);
                setNotes(next);
              },
            })}
      />
    </div>
  );
}