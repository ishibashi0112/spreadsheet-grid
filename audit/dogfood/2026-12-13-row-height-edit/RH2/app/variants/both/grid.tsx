'use client';
import { useState } from 'react';
import { createSpreadsheetGrid, standardFeatures, rowHeightsFeature, rowEditFeature } from '@ishibashi0112/spreadsheet-grid/lite';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import type { Report } from '@/lib/data';
import { sharedColumns, sharedGetRowHeight, sharedValidateRow } from '@/lib/grid-shared';

const Grid = createSpreadsheetGrid({ features: { ...standardFeatures, rowHeights: rowHeightsFeature, rowEdit: rowEditFeature } });

declare global {
  interface Window {
    __variantLog?: string[];
  }
}
const log = (s: string) => (window.__variantLog ??= []).push(s);

export function VariantGrid({ initialRows }: { initialRows: Report[] }) {
  const [rows, setRows] = useState(initialRows);
  return (
    <div style={{ height: '90vh' }}>
      <Grid
        rows={rows}
        onRowsChange={(next) => {
          log('onRowsChange');
          setRows(next);
        }}
        columns={sharedColumns}
        rowKeyGetter={(row) => row.id}
        localeText={localeTextEn}
        rowHeight={36}
        height="100%"
        getRowHeight={sharedGetRowHeight} editMode="row" validateRow={sharedValidateRow} onRowEditStart={() => log("start")} onRowEditStop={(p) => log("stop " + p.reason)}
      />
    </div>
  );
}
