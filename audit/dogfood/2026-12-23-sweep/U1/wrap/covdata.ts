// 機能を広くふむための表(React 版・Solid 版で同じ props を使う)
export type Row = { id: number; parent: number | null; label: string | null; name: string; dept: string; rank: string; owner: string; tags: string[]; qty: number | null; price: number | null; day: string; cal: string; at: string; dt: string; done: boolean; memo: string }
function rnd(seed: number) { let a = seed; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
const DEPT = ['営業', '開発', '総務', '製造']; const RANK = ['A', 'B', 'C']; const TAGS = ['急ぎ', '新規', '継続', '要確認']
export const OWN = Array.from({ length: 40 }, (_, i) => ({ value: `u${i + 1}`, label: ['田中', '佐藤', '青木', 'Suzuki', 'カトウ'][i % 5] + (i + 1), description: `id ${i + 1}` }))
const p2 = (n: number) => String(n).padStart(2, '0')
export function make(n: number, v: string): Row[] {
  const r = rnd(7); const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)]
  return Array.from({ length: n }, (_, i) => ({
    id: i + 1, parent: v === 'tree' && i % 6 !== 0 ? (i % 6 > 3 ? i - (i % 6) + 2 : i - (i % 6) + 1) : null, label: v === 'label' && i % 9 === 0 ? `区切り ${i / 9 + 1}` : null,
    name: `品目 ${p2(Math.floor(r() * 90))}-${i + 1}`, dept: pick(DEPT), rank: pick(RANK), owner: pick(OWN).value, tags: TAGS.filter(() => r() < 0.3),
    qty: r() < 0.08 ? null : Math.floor(r() * 500), price: r() < 0.08 ? null : Math.round(r() * 100000) / 100, day: `2026-${p2(1 + Math.floor(r() * 12))}-${p2(1 + Math.floor(r() * 28))}`,
    cal: r() < 0.1 ? '' : `2026-${p2(1 + Math.floor(r() * 12))}-${p2(1 + Math.floor(r() * 28))}`, at: `${p2(Math.floor(r() * 24))}:${p2(Math.floor(r() * 4) * 15)}`, dt: `2026-0${1 + Math.floor(r() * 9)}-1${Math.floor(r() * 9)}T0${Math.floor(r() * 9)}:30`,
    done: r() < 0.4, memo: r() < 0.3 ? `備考 ${i}` : '',
  }))
}
const opt = (a: string[]) => a.map((x) => ({ value: x, label: x }))
export function cols(v: string): any[] {
  return [
    { key: 'name', title: '品目', width: 170, pinned: 'left', filterType: 'text', editable: true },
    { key: 'dept', title: '部門', width: 90, filterType: 'set', editor: { type: 'select', options: opt(DEPT) }, rowGroup: v === 'group', spanRows: v === 'span' },
    { key: 'rank', title: 'ランク', width: 80, filterType: 'select', editor: { type: 'select', options: [{ value: 'A', label: '優' }, { value: 'B', label: '良' }, { value: 'C', label: '可' }], clipboard: 'label' }, valueFormatter: ({ value }: any) => ({ A: '優', B: '良', C: '可' } as any)[value] ?? String(value ?? ''), conditionalFormat: { chips: { A: 'good', B: 'info', C: 'warning' } }, rowGroup: v === 'group', spanRows: v === 'span' },
    { key: 'owner', title: '担当', width: 120, filterType: 'set', filterOptions: OWN, editor: { type: 'select', options: OWN, search: true, clipboard: 'label', fillRow: (o: any) => ({ memo: o.label }) }, valueFormatter: ({ value }: any) => OWN.find((o) => o.value === value)?.label ?? '' },
    { key: 'tags', title: 'タグ', width: 150, filterType: 'set', editor: { type: 'select', multiple: true, options: opt(TAGS) } },
    { key: 'qty', title: '数', width: 80, align: 'right', filterType: 'numberSet', editor: { type: 'number', min: 0, integer: true }, aggFunc: 'sum', conditionalFormat: { dataBar: {} } },
    { key: 'price', title: '単価', width: 110, align: 'right', filterType: 'number', editor: { type: 'number' }, aggFunc: 'avg', conditionalFormat: { colorScale: { type: 'sequential' } }, valueFormatter: ({ value }: any) => (typeof value === 'number' ? value.toFixed(2) : String(value ?? '')) },
    { key: 'total', title: '金額', width: 120, align: 'right', filterType: 'number', aggFunc: 'max', getValue: (r: Row) => (r.qty == null || r.price == null ? null : r.qty * r.price) },
    { key: 'day', title: '日付', width: 120, filterType: 'dateSet', editor: { type: 'date', picker: 'native' } },
    { key: 'cal', title: '期日', width: 120, filterType: 'dateSet', editor: { type: 'date' }, aggFunc: 'min' },
    { key: 'at', title: '時刻', width: 80, editor: { type: 'time', picker: 'list' } },
    { key: 'dt', title: '日時', width: 150, editor: { type: 'datetime' } },
    { key: 'done', title: '済', width: 60, editor: { type: 'checkbox' }, filterType: 'set' },
    { key: 'memo', title: '備考', width: 160, filterType: 'textSet', editor: { type: 'text', multiline: true }, wrapText: v === 'flat', validate: ({ value }: any) => (String(value ?? '').length > 12 ? '12 文字まで' : true), cellNote: ({ row }: any) => (row?.memo ? 'メモあり' : undefined) },
  ].map((c) => (v === 'group' && c.key === 'tags' ? { ...c, hidden: false } : c))
}
let seq = 10000
export const createRow = (): Row => ({ ...make(1, 'flat')[0], id: seq++, name: '', qty: null, price: null, parent: null, label: null })
export function props(v: string): any {
  const base = { rowKeyGetter: (r: Row) => r.id, createRow, height: 560, fillHandle: true, find: { replace: true }, enableGlobalFilter: true, showFilterChipBar: true, trackChanges: { rows: true }, enableContextMenu: 'standard', highlightChanges: true, enableRowSelection: true, hoverHighlight: 'cross', enableAdvancedFilter: true, copyHeaders: v === 'label', columnDragMotion: v === 'tree' ? 'live' : 'ghost', totalRow: true }
  const tot = { ...make(1, 'flat')[0], id: -1, name: '固定' }
  if (v === 'flat') return { ...base, enableRowDrag: true, pinnedTopRows: [tot], pinnedBottomRows: [{ ...tot, id: -2, name: '固定(下)' }], newRow: true, getRowHeight: (r: Row) => (r.id % 7 === 0 ? 48 : undefined) }
  if (v === 'group') return { ...base, headerFilters: true, filterConditions: 2 }
  if (v === 'label') return { ...base, enableRowDrag: true, rowDragMotion: 'live', labelRow: { isLabelRow: (r: Row) => r.label !== null, getLabel: (r: Row) => r.label ?? '', sticky: true } }
  if (v === 'tree') return { ...base, treeData: { getParentKey: (r: Row) => r.parent, column: 'name' }, columnGroups: [{ key: 'g1', title: '人', children: ['dept', 'rank', 'owner'], collapsible: { keep: ['dept'] } }, { key: 'g2', title: '数', children: ['qty', 'price', 'total'] }] }
  if (v === 'span') return { ...base, pagination: { pageSize: 50 }, editMode: 'row' }
  if (v === 'auto') return { ...base, autoHeight: true, headerFilters: { operators: true } }
  return base
}
