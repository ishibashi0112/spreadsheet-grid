import { numberFormatter, type GridColumn } from '@ishibashi0112/spreadsheet-grid'
import { CATEGORIES, STATUSES, type PoLine } from './data'

const categoryLabel = new Map<string, string>(CATEGORIES.map((o) => [o.value, o.label]))
const statusLabel = new Map<string, string>(STATUSES.map((o) => [o.value, o.label]))

export const columns: GridColumn<PoLine>[] = [
  { key: 'id', title: '明細ID', width: 90, readOnly: true, filterType: 'text' },
  { key: 'supplier', title: '仕入先', width: 120, filterType: 'text' },
  { key: 'item', title: '品名', width: 150, filterType: 'text' },
  {
    key: 'category',
    title: '区分',
    width: 90,
    editor: { type: 'select', options: CATEGORIES },
    valueFormatter: ({ value }) => categoryLabel.get(String(value)) ?? String(value ?? ''),
    filterType: 'set',
    filterOptions: CATEGORIES,
  },
  {
    key: 'qty',
    title: '数量',
    width: 80,
    align: 'right',
    editor: { type: 'number', min: 1, integer: true },
    // 500 を超える数量は印を付ける(値は入る = mark)
    validate: ({ value }) => (typeof value === 'number' && value > 500 ? '数量は 500 以下にしてください' : true),
    validationMode: 'mark',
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
    getValue: (row) => (row.qty ?? 0) * (row.unitPrice ?? 0),
    valueFormatter: numberFormatter(),
    filterType: 'number',
  },
  { key: 'dueDate', title: '納期', width: 110, editor: { type: 'date' }, filterType: 'date' },
  {
    key: 'status',
    title: '状態',
    width: 100,
    editor: { type: 'select', options: STATUSES },
    valueFormatter: ({ value }) => statusLabel.get(String(value)) ?? String(value ?? ''),
    filterType: 'set',
    filterOptions: STATUSES,
  },
  { key: 'remark', title: '備考', width: 160, filterType: 'text' },
  {
    key: 'internalCost',
    title: '社内原価',
    width: 100,
    align: 'right',
    editor: { type: 'number', min: 0 },
    valueFormatter: numberFormatter(),
    filterType: 'number',
  },
]