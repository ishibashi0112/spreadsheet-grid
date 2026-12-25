// 両版共通: 既定の行・列・通知の記録
export const w = window as any
w.log = []
export const LOGS = ['onActiveCellChange','onCellClick','onCellDoubleClick','onStateChange','onUndoRedoStateChange','onChangesChange','onSortChange','onFiltersChange','onRowSelectionChange','onPageChange','onScroll','onFindChange','onRowEditStart','onRowEditStop','onRowMove','onPasteSkipped','onContextMenuOpen','onColumnGroupOpenChange','onTreeRowOpenChange']
export const mkRows = (n = 60) => Array.from({ length: n }, (_, i) => ({ id: i + 1, code: 'A-' + String(i + 1).padStart(3, '0'), name: ['りんご','みかん','ぶどう','もも','なし'][i % 5] + (i + 1), qty: (i * 7) % 50, price: 100 + i, date: '2026-01-' + String((i % 28) + 1).padStart(2, '0'), status: ['open','doing','done'][i % 3], done: i % 2 === 0, note: 'n' + i, memo: 'm' + i }))
export const mkCols = () => [
  { key: 'code', title: '品番', width: 90, filterType: 'text' },
  { key: 'name', title: '品名', width: 120, filterType: 'text' },
  { key: 'qty', title: '数量', width: 90, editor: { type: 'number' }, filterType: 'number', aggFunc: 'sum' },
  { key: 'price', title: '単価', width: 90, editor: { type: 'number', min: 0 }, filterType: 'auto' },
  { key: 'date', title: '日付', width: 120, editor: { type: 'date' }, filterType: 'dateSet' },
  { key: 'status', title: '状態', width: 110, editor: { type: 'select', options: [{ value: 'open', label: '未着手' }, { value: 'doing', label: '作業中' }, { value: 'done', label: '完了' }] }, filterType: 'set' },
  { key: 'done', title: '済', width: 60, editor: { type: 'checkbox' } },
  { key: 'note', title: '備考', width: 160 },
  { key: 'memo', title: '編集不可', width: 120, editable: false },
]
const safe = (v: any): any => { try { return JSON.parse(JSON.stringify(v, (k, x) => (k === 'event' || k === 'column' || typeof x === 'function' ? undefined : x))) } catch { return '[?]' } }
export const logged = (p: any) => {
  const out: any = {}
  for (const n of LOGS) out[n] = (...a: any[]) => { w.log.push([n, safe(a[0]), a.length > 1 ? safe(a[1]) : undefined]); return p[n]?.(...a) }
  for (const n of p.noLog ?? []) delete out[n]
  return out
}