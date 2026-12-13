'use client';
import { useState } from 'react';
import { createSpreadsheetGrid, standardFeatures, rowHeightsFeature, rowEditFeature } from '@ishibashi0112/spreadsheet-grid/lite';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import type { Report } from '@/lib/data';
import { sharedColumns } from '@/lib/grid-shared';

const Grid = createSpreadsheetGrid({ features: { ...standardFeatures, rowHeights: rowHeightsFeature, rowEdit: rowEditFeature } });

// 端の値: NaN / 0 / 負 / 小数 / 1px / とても高い行
function edgeHeight(row: Report): number | undefined {
  switch (row.id % 8) {
    case 1: return NaN;
    case 2: return 0;
    case 3: return -10;
    case 4: return 47.5;
    case 5: return 1;
    case 6: return row.id === 6 ? 2000 : undefined;
    case 7: return Infinity;
    default: return undefined;
  }
}

export function VariantGrid({ initialRows }: { initialRows: Report[] }) {
  const [rows, setRows] = useState(initialRows);
  return (
    <div style={{ height: '90vh' }}>
      <Grid
        rows={rows}
        onRowsChange={setRows}
        columns={sharedColumns}
        rowKeyGetter={(row) => row.id}
        localeText={localeTextEn}
        rowHeight={36}
        height="100%"
        getRowHeight={edgeHeight}
        editMode="row"
      />
    </div>
  );
}
