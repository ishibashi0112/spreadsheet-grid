'use client';

import { useMemo, useRef, useState } from 'react';
import {
  createSpreadsheetGrid,
  standardFeatures,
  filteringFeature,
  columnMenuFeature,
  toolPanelFeature,
  advancedFilterFeature,
  printFeature,
  type GridColumn,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid/lite';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import { generateDeals, type Deal } from '@/lib/deals';

const GRIDS = {
  none: createSpreadsheetGrid({ features: {} }),
  std: createSpreadsheetGrid({ features: standardFeatures }),
  'af-no-toolpanel': createSpreadsheetGrid({
    features: { filtering: filteringFeature, columnMenu: columnMenuFeature, advancedFilter: advancedFilterFeature },
  }),
  'af-no-filtering': createSpreadsheetGrid({
    features: { toolPanel: toolPanelFeature, columnMenu: columnMenuFeature, advancedFilter: advancedFilterFeature },
  }),
  'std-af': createSpreadsheetGrid({ features: { ...standardFeatures, advancedFilter: advancedFilterFeature } }),
  'std-print': createSpreadsheetGrid({ features: { ...standardFeatures, print: printFeature } }),
} as const;

const columns: GridColumn<Deal>[] = [
  { key: 'id', title: 'ID', width: 90, filterType: 'text' },
  { key: 'company', title: 'Company', width: 190, filterType: 'text' },
  { key: 'stage', title: 'Stage', width: 140, filterType: 'select' },
  { key: 'amount', title: 'Amount', width: 120, align: 'right', filterType: 'number' },
  { key: 'region', title: 'Region', width: 130, filterType: 'set' },
];

export function Bare({ kind }: { kind: string }) {
  const Grid = GRIDS[(kind in GRIDS ? kind : 'std') as keyof typeof GRIDS];
  const gridRef = useRef<SpreadsheetGridHandle<Deal>>(null);
  const rows = useMemo(() => generateDeals(300), []);
  const [out, setOut] = useState('');
  return (
    <main className="flex h-screen flex-col gap-2 p-4">
      <div className="flex gap-2">
        <span data-testid="kind">{kind}</span>
        <button type="button" className="rounded border px-2" onClick={async () => setOut(JSON.stringify(await gridRef.current?.print()))}>
          print()
        </button>
        <button type="button" className="rounded border px-2" onClick={() => { gridRef.current?.openAdvancedFilter(); setOut('openAdvancedFilter called'); }}>
          openAdvancedFilter()
        </button>
        <output data-testid="out">{out}</output>
      </div>
      <div className="min-h-0 flex-1">
        <Grid
          ref={gridRef}
          rows={rows}
          columns={columns}
          rowKeyGetter={(row) => row.id}
          localeText={localeTextEn}
          enableAdvancedFilter
          printShortcut
          showFilterChipBar
          height="100%"
        />
      </div>
    </main>
  );
}
