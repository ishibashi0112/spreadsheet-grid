'use client';

import { useState } from 'react';
import { createSpreadsheetGrid, standardFeatures } from '@ishibashi0112/spreadsheet-grid/lite';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import type { Task } from '../lib/types';
import { columns, columnGroups, getRowHeight, rowKeyGetter, treeData } from '../columns';

// わざと standardFeatures だけ(ツリー・結合・行の高さ・…を入れていない)
const Grid = createSpreadsheetGrid({ features: standardFeatures });

export function MissingGrid({ initialRows }: { initialRows: Task[] }) {
  const [rows, setRows] = useState(initialRows);
  return (
    <div style={{ height: '100vh', padding: 12 }}>
      <Grid
        rows={rows}
        onRowsChange={setRows}
        columns={columns}
        columnGroups={columnGroups}
        rowKeyGetter={rowKeyGetter}
        treeData={treeData}
        getRowHeight={getRowHeight}
        rangeDecorations={[{ id: 'x', rowKeys: [rows[0].id], columnKeys: ['start'], label: 'Sprint' }]}
        trackChanges={{ baseline: initialRows, changedOnly: false }}
        headerFilters
        pagination={{ pageSize: 100 }}
        localeText={localeTextEn}
        theme="class"
        height="100%"
      />
    </div>
  );
}
