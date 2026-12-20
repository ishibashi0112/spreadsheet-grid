import { numberFormatter, type GridColumn, type GridColumnGroup } from '@ishibashi0112/spreadsheet-grid'
import { REGIONS, STATUSES, type Order } from './data'

const statusLabel = new Map<string, string>(STATUSES.map((o) => [o.value, o.label]))
const regionOptions = REGIONS.map((r) => ({ value: r, label: r }))

export const initialColumns: GridColumn<Order>[] = [
  { key: 'orderNo', title: '受注番号', width: 100, readOnly: true, filterType: 'number', align: 'right' },
  { key: 'customer', title: '顧客', width: 140, filterType: 'text' },
  {
    key: 'region',
    title: '地域',
    width: 90,
    editor: { type: 'select', options: regionOptions },
    filterType: 'set',
    filterOptions: regionOptions,
  },
  { key: 'product', title: '品名', width: 170, filterType: 'textSet' },
  {
    key: 'qty',
    title: '数量',
    width: 80,
    align: 'right',
    editor: { type: 'number', min: 1, max: 9999, integer: true },
    filterType: 'number',
  },
  {
    key: 'unitPrice',
    title: '単価',
    width: 100,
    align: 'right',
    editor: { type: 'number', min: 0 },
    valueFormatter: numberFormatter(),
    filterType: 'number',
  },
  {
    key: 'amount',
    title: '金額',
    width: 110,
    align: 'right',
    getValue: (row) => row.qty * row.unitPrice,
    valueFormatter: numberFormatter(),
    filterType: 'number',
  },
  {
    key: 'orderDate',
    title: '受注日',
    width: 110,
    editor: { type: 'date' },
    filterType: 'dateSet',
  },
  {
    key: 'status',
    title: '状態',
    width: 100,
    editor: { type: 'select', options: STATUSES },
    valueFormatter: ({ value }) => statusLabel.get(String(value)) ?? String(value ?? ''),
    filterType: 'set',
    filterOptions: STATUSES,
  },
  {
    key: 'secret',
    title: '粗利率(社外秘)',
    width: 120,
    align: 'right',
    editor: { type: 'number' },
    filterType: 'number',
  },
]

export const columnGroups: GridColumnGroup[] = [
  { key: 'deal', title: '受注先', children: ['customer', 'region'] },
  {
    key: 'money',
    title: '数量と金額',
    children: ['qty', 'unitPrice', 'amount', 'secret'],
    collapsible: { keep: ['amount'] },
  },
]