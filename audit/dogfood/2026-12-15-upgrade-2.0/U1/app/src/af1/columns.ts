import type { GridColumn, GridColumnGroup } from '@ishibashi0112/spreadsheet-grid';
import { CATEGORIES, REGIONS, REPS, STATUSES, type Sale } from './data';

const yen = (p: { value: unknown }) =>
  typeof p.value === 'number' ? `¥${p.value.toLocaleString('ja-JP')}` : '';

export const defaultColumns: GridColumn<Sale>[] = [
  { key: 'id', title: '伝票番号', width: 110, pinned: 'left', filterType: 'text', editable: false },
  { key: 'date', title: '日付', width: 120, editor: { type: 'date' }, filterType: 'dateSet' },
  {
    key: 'region',
    title: '地域',
    width: 90,
    editor: { type: 'select', options: REGIONS.map((v) => ({ value: v, label: v })) },
    filterType: 'select',
    filterOptions: REGIONS.map((r) => ({ value: r, label: r })),
  },
  { key: 'branch', title: '支店', width: 120, filterType: 'textSet' },
  {
    key: 'rep',
    title: '担当',
    width: 120,
    editor: { type: 'select', options: REPS.map((r) => ({ value: r, label: r })), search: true },
    filterType: 'select',
  },
  { key: 'category', title: '商品分類', width: 120, filterType: 'set', editor: { type: 'select', options: CATEGORIES.map((v) => ({ value: v, label: v })) } },
  { key: 'product', title: '商品名', width: 170, filterType: 'text' },
  { key: 'qty', title: '数量', width: 100, align: 'right', editor: { type: 'number', min: 0, integer: true }, filterType: 'numberSet', aggFunc: 'sum' },
  {
    key: 'amount',
    title: '金額',
    width: 150,
    align: 'right',
    editor: { type: 'number', min: 0 },
    filterType: 'number',
    aggFunc: 'sum',
    valueFormatter: yen,
    conditionalFormat: { dataBar: {} },
  },
  {
    key: 'margin',
    title: '粗利率 %',
    width: 100,
    align: 'right',
    editor: { type: 'number' },
    filterType: 'number',
    aggFunc: 'avg',
    valueFormatter: (p) => (typeof p.value === 'number' ? `${p.value.toFixed(1)}%` : ''),
    conditionalFormat: { colorScale: { type: 'diverging', min: 5, mid: 25, max: 45 } },
  },
  {
    key: 'status',
    title: '状態',
    width: 110,
    editor: { type: 'select', options: STATUSES.map((v) => ({ value: v, label: v })) },
    filterType: 'select',
    conditionalFormat: { chips: { 未確定: 'warning', 確定: 'info', 出荷済: 'good', 取消: 'critical' } },
  },
  { key: 'confirmed', title: '確定', width: 70, align: 'center', editor: { type: 'checkbox' } },
  { key: 'note', title: '備考', width: 220, filterType: 'text', wrapText: true },
];

export const columnGroups: GridColumnGroup[] = [
  { key: 'where', title: '販売先', children: ['region', 'branch', 'rep'] },
  { key: 'item', title: '商品', children: ['category', 'product', 'qty'] },
  { key: 'money', title: '金額', children: ['amount', 'margin'] },
];
