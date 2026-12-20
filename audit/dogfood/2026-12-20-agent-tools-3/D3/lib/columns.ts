// 4 つのページで共通の列定義と、最初のメモ(列定義は関数を含むので、クライアントの部品の中だけで使う)
import type { GridCellNote, GridColumn } from '@ishibashi0112/spreadsheet-grid';
import { PRODUCTS, REGIONS, type Sale } from './data';

const regionLabel = new Map<string, string>(REGIONS.map((o) => [o.value, o.label]));

// group = true のとき、地域でまとめて数量と金額を合計する
export const buildColumns = (group: boolean): GridColumn<Sale>[] => [
  { key: 'id', title: '伝票', width: 70, filterType: 'number' },
  {
    key: 'region',
    title: '地域',
    width: 90,
    rowGroup: group,
    ...(group ? { groupLabel: 'formatted' as const } : {}),
    editable: true,
    editor: { type: 'select', options: REGIONS.map((o) => ({ value: o.value, label: o.label })) },
    valueFormatter: ({ value }) => regionLabel.get(String(value)) ?? String(value ?? ''),
    filterType: 'select',
  },
  { key: 'prefecture', title: '都道府県', width: 90, filterType: 'text', editable: true, editor: { type: 'text' } },
  { key: 'date', title: '売上日', width: 110, filterType: 'date', editable: true, editor: { type: 'date', picker: 'native', strict: true } },
  {
    key: 'product',
    title: '商品',
    width: 110,
    filterType: 'select',
    editable: true,
    editor: { type: 'select', options: PRODUCTS.map((p) => ({ value: p, label: p })) },
  },
  {
    key: 'qty',
    title: '数量',
    width: 80,
    align: 'right',
    aggFunc: 'sum',
    filterType: 'number',
    editable: true,
    editor: { type: 'number', min: 0, max: 999, integer: true },
    validationMode: 'reject',
  },
  { key: 'amount', title: '金額', width: 100, align: 'right', aggFunc: 'sum', filterType: 'number', editable: true, editor: { type: 'number', min: 0 } },
  // 原価は AI に見せない(columnHints で false)
  { key: 'cost', title: '原価', width: 100, align: 'right', filterType: 'number', editable: true, editor: { type: 'number', min: 0 } },
  { key: 'store', title: '店舗(読み取り専用)', width: 130, filterType: 'text', readOnly: true },
  { key: 'note', title: '備考', width: 180, filterType: 'text', editable: true, editor: { type: 'text' } },
];

// 最初のメモ(行 1 と 2 と 3。行 2 の数量は読み取り専用のメモ、行 3 は AI に見せない原価の列)
export const initialNotes = (): GridCellNote[] => [
  { rowKey: 1, columnKey: 'product', text: '仕入れ先に確認中' },
  { rowKey: 2, columnKey: 'qty', text: '棚卸しで確定(触らない)', readOnly: true },
  { rowKey: 3, columnKey: 'cost', text: '原価は見積もり' },
];

// 足す行の初期値(id は呼ぶ側で決める)
export const blankSale = (id: number): Sale => ({
  id,
  date: '',
  region: 'kanto',
  prefecture: '',
  store: '新規',
  rep: '',
  product: 'ノート',
  qty: 0,
  amount: 0,
  cost: 0,
  note: '',
});

export const columnHints: Record<string, string | false> = { cost: false, amount: '円・税込' };