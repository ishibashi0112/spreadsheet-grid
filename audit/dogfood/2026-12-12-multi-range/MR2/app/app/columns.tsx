'use client';

import { numberFormatter, type GridColumn } from '@ishibashi0112/spreadsheet-grid/lite';
import { STATUSES, WAREHOUSES, type StockItem } from './lib/inventory';

const intFormat = numberFormatter({ maximumFractionDigits: 0 });
const warehouseLabel = new Map<string, string>(WAREHOUSES.map((w) => [w.value, w.label]));
const statusLabel = new Map<string, string>(STATUSES.map((s) => [s.value, s.label]));

export const columns: GridColumn<StockItem>[] = [
  { key: 'sku', title: 'SKU', width: 124, pinned: 'left', editable: false, filterType: 'text' },
  { key: 'product', title: 'Product', width: 220, minWidth: 160, editable: true, filterType: 'text' },
  {
    key: 'warehouse',
    title: 'Warehouse',
    width: 160,
    editable: true,
    editor: { type: 'select', options: WAREHOUSES.map((w) => ({ value: w.value, label: w.label })), clipboard: 'label' },
    valueFormatter: ({ value }) => warehouseLabel.get(String(value)) ?? String(value ?? ''),
    filterType: 'set',
  },
  {
    key: 'onHand',
    title: 'On hand',
    width: 110,
    align: 'right',
    editable: true,
    editor: { type: 'number', min: 0, integer: true },
    valueFormatter: intFormat,
    filterType: 'number',
  },
  {
    key: 'reserved',
    title: 'Reserved',
    width: 110,
    align: 'right',
    editable: true,
    editor: { type: 'number', min: 0, integer: true },
    validate: ({ value, row }) =>
      value == null || row.onHand == null || Number(value) <= row.onHand || 'Reserved can’t exceed on hand',
    valueFormatter: intFormat,
    filterType: 'number',
  },
  {
    key: 'available',
    title: 'Available',
    width: 110,
    editable: false,
    align: 'right',
    getValue: (row) => (row.onHand ?? 0) - (row.reserved ?? 0),
    valueFormatter: intFormat,
  },
  { key: 'updatedAt', title: 'Updated at', width: 130, editable: true, editor: { type: 'date' }, filterType: 'dateSet' },
  {
    key: 'status',
    title: 'Status',
    width: 140,
    editable: true,
    editor: { type: 'select', options: STATUSES.map((s) => ({ value: s.value, label: s.label })), clipboard: 'label' },
    valueFormatter: ({ value }) => statusLabel.get(String(value)) ?? String(value ?? ''),
    filterType: 'set',
  },
];
