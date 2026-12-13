'use client';
import { useState } from 'react';
import { createSpreadsheetGrid, standardFeatures, rowEditFeature } from '@ishibashi0112/spreadsheet-grid/lite';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import type { Report } from '@/lib/data';
import { sharedColumns } from '@/lib/grid-shared';

const Grid = createSpreadsheetGrid({ features: { ...standardFeatures, rowEdit: rowEditFeature } });

declare global { interface Window { __bk?: { rows: () => Report[]; log: string[] } } }

export function VariantGrid({ initialRows }: { initialRows: Report[] }) {
  const [rows, setRows] = useState(initialRows);
  const log: string[] = (typeof window !== 'undefined' && window.__bk?.log) || [];
  if (typeof window !== 'undefined') window.__bk = { rows: () => rows, log };
  return (
    <div style={{ height: '90vh' }}>
      <Grid
        rows={rows}
        onRowsChange={(n) => { log.push('onRowsChange'); setRows(n); }}
        columns={sharedColumns}
        rowKeyGetter={(row) => row.id}
        localeText={localeTextEn}
        height="100%"
        editMode="row"
        onRowEditStop={(p) => log.push('stop ' + p.reason)}
        validateRow={(row) => {
          if (row.hours === 11) return { hourz: 'Typo key error' };
          if (row.hours === 7) return { id: 'Error on the read-only id column' };
          return null;
        }}
      />
    </div>
  );
}
