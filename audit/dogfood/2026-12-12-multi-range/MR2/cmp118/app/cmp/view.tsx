'use client';

// multiRangeSelection を書かない表(1.18.0 と比べる)
import { useEffect, useRef, useState } from 'react';
import {
  createSpreadsheetGrid,
  standardFeatures,
  selectionAggregatesFeature,
  contextMenuFeature,
  standardContextMenuFeature,
  fillHandleFeature,
  excelShortcutsFeature,
  motionExtrasFeature,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid/lite';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import '@ishibashi0112/spreadsheet-grid/style.css';
import '@ishibashi0112/spreadsheet-grid/themes/shadcn.css';
import { columns } from '../columns';
import { generateInventory, type StockItem } from '../lib/inventory';

const Grid = createSpreadsheetGrid({
  features: {
    ...standardFeatures,
    selectionAggregates: selectionAggregatesFeature,
    contextMenu: contextMenuFeature,
    standardContextMenu: standardContextMenuFeature,
    fillHandle: fillHandleFeature,
    excelShortcuts: excelShortcutsFeature,
    motionExtras: motionExtrasFeature,
  },
});

export function CmpView() {
  const [rows, setRows] = useState<StockItem[]>(() => generateInventory(8000));
  const gridRef = useRef<SpreadsheetGridHandle<StockItem>>(null);
  useEffect(() => {
    const w = window as unknown as Record<string, unknown>;
    w.__grid = gridRef.current;
    w.__rows = rows;
  });
  return (
    <main className="flex h-dvh flex-col p-2">
      <div className="min-h-0 flex-1">
        <Grid
          ref={gridRef}
          rows={rows}
          columns={columns}
          onRowsChange={(next) => {
            const w = window as unknown as { __log?: string[] };
            (w.__log ??= []).push('rowsChange');
            setRows(next);
          }}
          onStateChange={(s) => {
            const w = window as unknown as { __log?: string[] };
            (w.__log ??= []).push('state:' + JSON.stringify(s.sort));
          }}
          onActiveCellChange={(p) => {
            const w = window as unknown as { __log?: string[] };
            (w.__log ??= []).push('active:' + (p ? `${p.rowIndex},${p.colIndex}` : 'null'));
          }}
          rowKeyGetter={(row) => row.id}
          height="100%"
          theme="class"
          localeText={localeTextEn}
          enableContextMenu="standard"
          fillHandle
          excelShortcuts
          ariaLabel="Inventory"
        />
      </div>
    </main>
  );
}
