'use client';

import { useMemo, useRef, useState } from 'react';
import {
  createSpreadsheetGrid,
  exportFeature,
  filteringFeature,
  type GridCellNote,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid/lite';
import { useGridAgentTools } from '@ishibashi0112/spreadsheet-grid/ai';
import type { Sale } from '@/lib/data';
import { blankSale, buildColumns, columnHints, initialNotes } from '@/lib/columns';
import { ConfirmPanel, agentConfirm, logNotesChange, logRowsChange, logToolCall, useExposeAgent } from '@/lib/harness';

// メモ(cellNotesFeature)と右クリック(contextMenuFeature)を入れない表。読む道具のために exportFeature は入れる
const WithExport = createSpreadsheetGrid({ features: { filtering: filteringFeature, export: exportFeature } });
// ?export=0 のときは exportFeature も入れない
const WithoutExport = createSpreadsheetGrid({ features: { filtering: filteringFeature } });

const rowKeyGetter = (row: Sale) => row.id;

export function LiteGrid({ initialRows, withExport, readOnly }: { initialRows: Sale[]; withExport: boolean; readOnly: boolean }) {
  const Grid = withExport ? WithExport : WithoutExport;
  const [rows, setRows] = useState(initialRows);
  const [notes, setNotes] = useState<GridCellNote[]>(initialNotes);
  const nextId = useRef(initialRows.length + 1);
  const gridRef = useRef<SpreadsheetGridHandle<Sale>>(null);
  const columns = useMemo(() => buildColumns(false), []);
  const agentTools = useGridAgentTools({
    grid: gridRef,
    columns,
    name: 'lite',
    description: '/lite の売上の表(メモの部品なし)',
    columnHints,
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
        height={420}
        readOnly={readOnly}
        enableColumnFilter
        enableGlobalFilter
        // 入れていない部品の props(効かないはず)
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