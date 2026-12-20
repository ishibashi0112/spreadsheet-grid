'use client';

import { useEffect, useRef, useState } from 'react';
import {
  createSpreadsheetGrid,
  filteringFeature,
  paginationFeature,
  type GridColumn,
  type GridColumnGroup,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid/lite';
import { useGridAgentTools } from '@ishibashi0112/spreadsheet-grid/ai';
import { PRODUCTS, REGIONS, type Sale } from '@/lib/data';

// 絞り込みとページ送りだけの表(ほかの機能は入れない)
const Grid = createSpreadsheetGrid({ features: { filtering: filteringFeature, pagination: paginationFeature } });

const regionLabel = new Map<string, string>(REGIONS.map((o) => [o.value, o.label]));

const columns: GridColumn<Sale>[] = [
  { key: 'id', title: '伝票', width: 80, filterType: 'number' },
  {
    key: 'region',
    title: '地域',
    width: 100,
    // グルーピングの部品が無いので、まとめずに平らな表のまま(開発時に警告)
    rowGroup: true,
    filterType: 'select',
    editable: true,
    editor: { type: 'select', options: REGIONS.map((o) => ({ value: o.value, label: o.label })) },
    valueFormatter: ({ value }) => regionLabel.get(String(value)) ?? String(value ?? ''),
  },
  { key: 'prefecture', title: '都道府県', width: 100, filterType: 'text' },
  { key: 'date', title: '売上日', width: 120, filterType: 'date' },
  { key: 'product', title: '商品', width: 120, filterType: 'select', editable: true, editor: { type: 'select', options: PRODUCTS.map((p) => ({ value: p, label: p })) } },
  { key: 'qty', title: '数量', width: 90, align: 'right', filterType: 'number', editable: true, editor: { type: 'number' } },
  { key: 'amount', title: '金額', width: 120, align: 'right', filterType: 'number' },
  { key: 'cost', title: '原価', width: 120, align: 'right', filterType: 'number' },
];

const columnGroups: GridColumnGroup[] = [
  { key: 'where', title: '場所', children: ['region', 'prefecture'], collapsible: true },
  { key: 'money', title: '金額', children: ['qty', 'amount', 'cost'] },
];

const rowKeyGetter = (row: Sale) => row.id;

export function LiteSales({ initialRows, controlledColumns }: { initialRows: Sale[]; controlledColumns: boolean }) {
  const [rows, setRows] = useState(initialRows);
  // ?cols=1 のときだけ列の並びと固定を受け取る(onColumnsChange)
  const [cols, setCols] = useState(columns);
  const gridRef = useRef<SpreadsheetGridHandle<Sale>>(null);
  const agentTools = useGridAgentTools({
    grid: gridRef,
    columns: cols,
    columnGroups,
    name: 'lite',
    description: '機能を選んだ売上の表',
    columnHints: { cost: false },
    readRows: true,
    editCells: true,
    allowRowSelection: true,
    allowColumnLayout: true,
  });
  useEffect(() => {
    window.agentTools = agentTools;
    window.gridHandle = gridRef.current;
  }, [agentTools]);
  return (
    <Grid
      ref={gridRef}
      rows={rows}
      onRowsChange={setRows}
      columns={cols}
      {...(controlledColumns ? { onColumnsChange: setCols } : {})}
      rowKeyGetter={rowKeyGetter}
      height={480}
      enableColumnFilter
      enableGlobalFilter
      pagination={{ pageSize: 50 }}
      // 入れていない機能の props(どれも効かないはず)
      enableAdvancedFilter
      trackChanges
      columnGroups={columnGroups}
      treeData={{ getParentKey: () => null, column: 'prefecture' }}
    />
  );
}