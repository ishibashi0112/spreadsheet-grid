'use client';
import { useState } from 'react';
import { createSpreadsheetGrid, standardFeatures, rowHeightsFeature, rowEditFeature } from '@ishibashi0112/spreadsheet-grid/lite';
import type { GridRowHeightContext } from '@ishibashi0112/spreadsheet-grid/lite';
import type { Report } from '@/lib/data';
import { sharedColumns } from '@/lib/grid-shared';

const Grid = createSpreadsheetGrid({ features: { ...standardFeatures, rowHeights: rowHeightsFeature, rowEdit: rowEditFeature } });

export function ServerFnGrid({ initialRows, getRowHeight }: { initialRows: Report[]; getRowHeight: (row: Report, ctx: GridRowHeightContext) => number | undefined }) {
  const [rows, setRows] = useState(initialRows);
  return <div style={{ height: '90vh' }}><Grid rows={rows} onRowsChange={setRows} columns={sharedColumns} rowKeyGetter={(r) => r.id} getRowHeight={getRowHeight} editMode="row" height="100%" /></div>;
}
