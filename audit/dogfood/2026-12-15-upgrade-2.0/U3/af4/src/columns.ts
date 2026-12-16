import type { GridColumn } from '@ishibashi0112/spreadsheet-grid'
import { INDUSTRIES, PREFECTURES, RANKS, REGIONS, type Customer } from './data'

const yen = new Intl.NumberFormat('ja-JP')
const opts = (values: string[], blank = false) => [
  ...(blank ? [{ value: '', label: '(空白)' }] : []),
  ...values.map((v) => ({ value: v, label: v })),
]

export const customerColumns: GridColumn<Customer>[] = [
  { key: 'code', title: '顧客コード', width: 110, pinned: 'left', filterType: 'text' },
  { key: 'company', title: '会社名', width: 200, filterType: 'text', editor: { type: 'text' } },
  { key: 'contact', title: '担当者', width: 120, filterType: 'textSet', editor: { type: 'text' } },
  { key: 'prefecture', title: '都道府県', width: 100, filterType: 'set', filterOptions: opts(PREFECTURES, true) },
  {
    key: 'region',
    title: '地域',
    width: 90,
    filterType: 'select',
    filterOptions: opts(REGIONS),
    editor: { type: 'select', options: REGIONS.map((r) => ({ value: r, label: r })) },
  },
  { key: 'industry', title: '業種', width: 90, filterType: 'set', filterOptions: opts(INDUSTRIES) },
  {
    key: 'rank',
    title: 'ランク',
    width: 80,
    filterType: 'set',
    filterOptions: opts(RANKS),
    editor: { type: 'select', options: RANKS.map((r) => ({ value: r, label: r })) },
    conditionalFormat: { chips: { S: 'good', A: 'info', B: 'neutral', C: 'warning' } },
  },
  {
    key: 'annualSales',
    title: '年間売上(千円)',
    width: 130,
    filterType: 'number',
    editor: { type: 'number', min: 0 },
    valueFormatter: ({ value }) => (value === null || value === undefined ? '' : yen.format(value as number)),
    aggFunc: 'sum',
  },
  { key: 'employees', title: '従業員数', width: 100, filterType: 'numberSet', editor: { type: 'number', min: 0 } },
  { key: 'registeredAt', title: '登録日', width: 110, filterType: 'dateSet' },
  { key: 'lastDealAt', title: '最終取引日', width: 120, filterType: 'date', editor: new URLSearchParams(location.search).has('v1') ? { type: 'date', picker: 'native' } : { type: 'date' } },
  { key: 'active', title: '有効', width: 70, editor: { type: 'checkbox' } },
  { key: 'note', title: '備考', width: 200, filterType: 'text', editor: { type: 'text' } },
]
