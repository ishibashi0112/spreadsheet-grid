'use client';
import { useMemo } from 'react';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import { DataTable, dateColumn, describeMenu, textColumn, useGridHandle } from '@/lib/grid-kit';
import { described } from '@/lib/menu-fixture';
import { generateDeals, type Deal } from '@/lib/deals';

const columns = [textColumn<Deal>('id', 'ID', 90), textColumn<Deal>('company', 'Company'), dateColumn<Deal>('closeDate', 'Close date')];

export function GenericPage() {
  const ref = useGridHandle<Deal>();
  const rows = useMemo(() => generateDeals(100), []);
  return (
    <main className="h-screen p-4">
      <p data-testid="fixture">{described}</p>
      <DataTable<Deal>
        caption="Generic"
        ref={ref}
        rows={rows}
        columns={columns}
        rowKeyGetter={(r) => r.id}
        localeText={localeTextEn}
        enableContextMenu
        getContextMenuItems={(params) => [{ label: describeMenu(params), onSelect: () => {} }]}
        height={400}
      />
    </main>
  );
}
