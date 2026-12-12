'use client';

// 部品を入れずに multiRangeSelection を書いたとき
import { useEffect, useRef, useState } from 'react';
import { createSpreadsheetGrid, standardFeatures, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid/lite';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import '@ishibashi0112/spreadsheet-grid/style.css';
import '@ishibashi0112/spreadsheet-grid/themes/shadcn.css';
import { columns } from '../columns';
import { generateInventory, type StockItem } from '../lib/inventory';

const Grid = createSpreadsheetGrid({ features: standardFeatures });

export function NoFeatureView() {
  const [rows, setRows] = useState<StockItem[]>(() => generateInventory(8000));
  const gridRef = useRef<SpreadsheetGridHandle<StockItem>>(null);
  useEffect(() => {
    (window as unknown as Record<string, unknown>).__grid = gridRef.current;
  });
  return (
    <main className="flex h-dvh flex-col p-2">
      <h1 className="text-lg font-semibold">No feature</h1>
      <div className="min-h-0 flex-1">
        <Grid
          ref={gridRef}
          rows={rows}
          columns={columns}
          onRowsChange={setRows}
          rowKeyGetter={(row) => row.id}
          height="100%"
          theme="class"
          localeText={localeTextEn}
          multiRangeSelection
        />
      </div>
    </main>
  );
}
