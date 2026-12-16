'use client';

import { useMemo, useRef } from 'react';
import { SpreadsheetGrid, type GridColumn, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import { generateDeals, type Deal } from '@/lib/deals';

const columns: GridColumn<Deal>[] = [
  { key: 'id', title: 'ID', width: 90, filterType: 'text' },
  { key: 'company', title: 'Company', width: 190, filterType: 'text' },
  { key: 'stage', title: 'Stage', width: 140, filterType: 'select' },
  { key: 'amount', title: 'Amount', width: 120, align: 'right', filterType: 'number', aggFunc: 'sum' },
  { key: 'closeDate', title: 'Close date', width: 130, filterType: 'date' },
  { key: 'region', title: 'Region', width: 130, filterType: 'set' },
];

export function Reg() {
  const gridRef = useRef<SpreadsheetGridHandle<Deal>>(null);
  const rows = useMemo(() => generateDeals(400), []);
  return (
    <main className="h-screen p-4">
      <SpreadsheetGrid
        ref={gridRef}
        rows={rows}
        columns={columns}
        rowKeyGetter={(row) => row.id}
        localeText={localeTextEn}
        showFilterChipBar
        headerFilters
        totalRow
        enableContextMenu="standard"
        height="100%"
        onFiltersChange={(f) => { (window as unknown as { __ev: unknown[] }).__ev ??= []; (window as unknown as { __ev: unknown[] }).__ev.push(f); }}
      />
    </main>
  );
}
