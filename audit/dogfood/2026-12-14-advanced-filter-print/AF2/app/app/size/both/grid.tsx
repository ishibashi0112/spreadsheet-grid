'use client';

import { createSpreadsheetGrid, standardFeatures, advancedFilterFeature, printFeature, type GridColumn } from '@ishibashi0112/spreadsheet-grid/lite';
import '@ishibashi0112/spreadsheet-grid/style.css';

const Grid = createSpreadsheetGrid({ features: { ...standardFeatures, advancedFilter: advancedFilterFeature, print: printFeature, } });

type Row = { id: number; name: string; amount: number };
const rows: Row[] = Array.from({ length: 50 }, (_, i) => ({ id: i, name: 'Row ' + i, amount: i * 10 }));
const columns: GridColumn<Row>[] = [
  { key: 'name', title: 'Name', width: 160, filterType: 'text' },
  { key: 'amount', title: 'Amount', width: 120, filterType: 'number' },
];

export function SizeGrid() {
  return <div style={{ height: 400 }}><Grid rows={rows} columns={columns} rowKeyGetter={(r) => r.id} enableAdvancedFilter /></div>;
}
