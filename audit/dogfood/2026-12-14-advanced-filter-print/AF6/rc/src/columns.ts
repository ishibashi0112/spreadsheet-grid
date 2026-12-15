import { numberFormatter, type GridColumn } from '@ishibashi0112/spreadsheet-grid'
import { AREAS, OWNERS, STATUSES, type Order } from './data'

const toOptions = (values: readonly string[]) => values.map((value) => ({ value, label: value }))

export const columns: GridColumn<Order>[] = [
  { key: 'id', title: '受注番号', width: 110, pinned: 'left', filterType: 'text' },
  { key: 'customer', title: '顧客名', width: 150, editable: true, filterType: 'textSet' },
  {
    key: 'owner',
    title: '担当',
    width: 90,
    editable: true,
    editor: { type: 'select', options: toOptions(OWNERS) },
    filterType: 'select',
  },
  {
    key: 'area',
    title: '地域',
    width: 90,
    editable: true,
    editor: { type: 'select', options: toOptions(AREAS) },
    filterType: 'set',
  },
  {
    key: 'qty',
    title: '数量',
    width: 80,
    align: 'right',
    editable: true,
    editor: { type: 'number', min: 0 },
    filterType: 'number',
    aggFunc: 'sum',
  },
  {
    key: 'amount',
    title: '金額',
    width: 120,
    align: 'right',
    editable: true,
    editor: { type: 'number', min: 0 },
    valueFormatter: numberFormatter({ maximumFractionDigits: 0 }),
    filterType: 'numberSet',
    aggFunc: 'sum',
    conditionalFormat: { colorScale: {} },
  },
  { key: 'orderedAt', title: '受注日', width: 120, editable: true, editor: { type: 'date' }, filterType: 'dateSet' },
  {
    key: 'status',
    title: '状態',
    width: 100,
    editable: true,
    editor: { type: 'select', options: toOptions(STATUSES) },
    filterType: 'set',
    conditionalFormat: { chips: { 見積: 'info', 受注: 'good', 出荷済: 'neutral', 請求済: 'good', 取消: 'critical' } },
  },
  { key: 'confirmed', title: '確定', width: 70, editable: true, editor: { type: 'checkbox' } },
  { key: 'note', title: '備考', width: 150, editable: true, filterType: 'text' },
]

