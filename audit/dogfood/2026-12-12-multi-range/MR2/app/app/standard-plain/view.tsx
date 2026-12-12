'use client';

import { useState } from 'react';
import { createSpreadsheetGrid, standardFeatures } from '@ishibashi0112/spreadsheet-grid/lite';
import '@ishibashi0112/spreadsheet-grid/style.css';
import { columns } from '../columns';
import { generateInventory, type StockItem } from '../lib/inventory';

const Grid = createSpreadsheetGrid({ features: standardFeatures });

export function StandardPlainView() {
  const [rows, setRows] = useState<StockItem[]>(() => generateInventory(200));
  return (
    <main className="flex h-dvh flex-col p-2">
      <div className="min-h-0 flex-1">
        <Grid rows={rows} columns={columns} onRowsChange={setRows} rowKeyGetter={(row) => row.id} height="100%" />
      </div>
    </main>
  );
}
