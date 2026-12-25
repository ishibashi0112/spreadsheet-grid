import type { GridColumn } from '@ishibashi0112/spreadsheet-grid'
export type Row = { id: string; name: string; cat: string; qty: number | null; price: number | null; date: string; ok: boolean; note: string; tags: string[]; time: string; parent?: string }
export const cats = ['A', 'B', 'C', 'D']
export const mk = (n: number, p = 'r'): Row[] => Array.from({ length: n }, (_, i) => ({ id: p + i, name: `${p}-item${i}`, cat: cats[i % 4], qty: i, price: (i * 37) % 1000, date: `2026-12-${String((i % 28) + 1).padStart(2, '0')}`, ok: i % 3 === 0, note: 'n' + i, tags: [cats[i % 4]], time: '09:30' }))
const o = cats.map((v) => ({ value: v, label: '種' + v }))
export const cols: GridColumn<Row>[] = [
  { key: 'id', title: 'ID', width: 80, pinned: 'left', filterType: 'text' },
  { key: 'name', title: '名前', width: 160, editable: true, filterType: 'text' },
  { key: 'cat', title: '種類', width: 100, editable: true, editor: { type: 'select', options: o }, filterType: 'set' },
  { key: 'qty', title: '数', width: 100, align: 'right', editable: true, editor: { type: 'number', min: 0 }, filterType: 'number', aggFunc: 'sum' },
  { key: 'price', title: '単価', width: 100, align: 'right', editable: true, editor: { type: 'number' }, filterType: 'number', aggFunc: 'avg' },
  { key: 'date', title: '日付', width: 130, editable: true, editor: { type: 'date' }, filterType: 'dateSet' },
  { key: 'ok', title: '済', width: 60, editable: true, editor: { type: 'checkbox' } },
  { key: 'note', title: 'メモ', width: 200, editable: true, filterType: 'text' },
  { key: 'tags', title: '札', width: 160, editable: true, editor: { type: 'select', multiple: true, search: true, options: o }, filterType: 'set' },
  { key: 'time', title: '時刻', width: 90, editable: true, editor: { type: 'time' } },
]