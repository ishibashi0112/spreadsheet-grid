import type { GridColumn, GridColumnEditor, GridColumnGroup } from '@ishibashi0112/spreadsheet-grid';
import { CUSTOMERS, PAYMENT_TERMS, PRODUCTS, STATUSES, TAGS, type OrderLine, type Product, type TermKind } from './data';

const yen = new Intl.NumberFormat('ja-JP');

const productOptions = PRODUCTS.map((p) => ({ value: p.code, label: p.code, description: p.name, data: p }));
const customerOptions = CUSTOMERS.map((c) => ({ value: c, label: c }));

const TERM_EDITORS: Record<TermKind, GridColumnEditor<OrderLine> | undefined> = {
  discount: { type: 'number', min: 0, max: 50, integer: true },
  payment: { type: 'select', options: PAYMENT_TERMS },
  note: undefined,
};

const labelOf = (opts: { value: string; label: string }[]) => {
  const m = new Map(opts.map((o) => [o.value, o.label]));
  return ({ value }: { value: unknown }) => (value == null ? '' : (m.get(String(value)) ?? String(value)));
};
const paymentLabel = labelOf(PAYMENT_TERMS);

const TERM_KIND_OPTIONS = [
  { value: 'discount', label: '値引率(%)' },
  { value: 'payment', label: '支払条件' },
  { value: 'note', label: '特記' },
];

export const columns: GridColumn<OrderLine>[] = [
  { key: 'orderNo', title: '受注番号', width: 110, pinned: 'left', editable: true, filterType: 'textSet', headerFilter: { operators: true } },
  {
    key: 'customer',
    title: '取引先',
    width: 130,
    editable: true,
    filterType: 'set',
    editor: { type: 'select', options: customerOptions, search: true, allowFreeText: false },
  },
  { key: 'orderDate', title: '受注日', width: 120, editable: true, filterType: 'dateSet', editor: { type: 'date' } },
  {
    key: 'product',
    title: '品番',
    width: 110,
    editable: true,
    filterType: 'textSet',
    editor: {
      type: 'select',
      options: productOptions,
      search: true,
      fillRow: (option) => {
        const p = option.data as Product;
        return { productName: p.name, unitPrice: p.price };
      },
    },
  },
  { key: 'productName', title: '品名', width: 160, editable: false, filterType: 'text' },
  {
    key: 'tags',
    title: 'タグ',
    width: 170,
    editable: true,
    filterType: 'set',
    editor: { type: 'select', multiple: true, search: true, options: TAGS },
  },
  { key: 'qty', title: '数量', width: 80, align: 'right', editable: true, filterType: 'numberSet', editor: { type: 'number', min: 1, integer: true }, aggFunc: 'sum' },
  {
    key: 'unitPrice',
    title: '単価',
    width: 100,
    align: 'right',
    editable: true,
    filterType: 'numberSet',
    editor: { type: 'number', min: 0 },
    valueFormatter: ({ value }) => (value == null || value === '' ? '' : `¥${yen.format(Number(value))}`),
  },
  {
    key: 'amount',
    title: '金額',
    width: 120,
    align: 'right',
    editable: false,
    filterType: 'number',
    getValue: (row) => (row.qty == null || row.unitPrice == null ? null : row.qty * row.unitPrice),
    valueFormatter: ({ value }) => (value == null ? '' : `¥${yen.format(Number(value))}`),
  },
  { key: 'deliveryAt', title: '納品日時', width: 150, editable: true, filterType: 'text', editor: { type: 'datetime', defaultTime: '09:00', timeInput: true } },
  { key: 'cutoff', title: '締め', width: 80, editable: true, editor: { type: 'time', picker: 'list', step: 30 } },
  {
    key: 'status',
    title: '状態',
    width: 100,
    editable: true,
    filterType: 'select',
    filterOptions: STATUSES,
    editor: { type: 'select', options: STATUSES, clipboard: 'label' },
    valueFormatter: labelOf(STATUSES),
    conditionalFormat: {
      chips: { draft: 'neutral', pending: 'warning', approved: 'good', rejected: 'critical' },
    },
  },
  { key: 'approver', title: '承認者', width: 90, editable: true, filterType: 'set' },
  { key: 'termKind', title: '条件の種類', width: 130, editable: true, editor: { type: 'select', options: TERM_KIND_OPTIONS, clipboard: 'label' }, valueFormatter: labelOf(TERM_KIND_OPTIONS) },
  {
    key: 'termValue',
    title: '条件の値',
    width: 160,
    editable: true,
    editor: { type: 'text' },
    editorForRow: (row) => TERM_EDITORS[row.termKind],
    valueFormatter: ({ row, value }) => (row?.termKind === 'payment' ? paymentLabel({ value }) : row?.termKind === 'discount' && value !== '' && value != null ? `${value}%` : String(value ?? '')),
  },
  { key: 'note', title: '備考', width: 160, editable: true, filterType: 'text' },
];

export const columnGroups: GridColumnGroup[] = [
  { key: 'order', title: '受注', children: ['customer', 'orderDate'] },
  {
    key: 'lineItem',
    title: '明細',
    collapsible: { keep: ['amount'] },
    children: [{ key: 'goods', title: '商品', children: ['product', 'productName', 'tags'] }, 'qty', 'unitPrice', 'amount'],
  },
  { key: 'delivery', title: '納品', children: ['deliveryAt', 'cutoff'] },
  { key: 'approval', title: '承認', collapsible: true, children: ['status', 'approver'] },
  { key: 'terms', title: '条件', children: ['termKind', 'termValue'] },
];
