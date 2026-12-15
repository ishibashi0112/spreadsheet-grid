// 型の確かめ(手で組む詳細フィルター・印刷の結果・serverSide の問い合わせ)
import type { GridAdvancedFilter, GridAdvancedFilterGroup, GridAdvancedFilterCondition, GridPrintResult, GridPrintStatus, GridPrintOptions, ServerSideQuery } from '@ishibashi0112/spreadsheet-grid'

export const cond: GridAdvancedFilterCondition = { columnKey: 'area', filter: { kind: 'set', mode: 'include', values: ['関東'] }, not: true }
export const group: GridAdvancedFilterGroup = { join: 'or', items: [cond, { columnKey: 'note', filter: { kind: 'text', value: '', mode: 'notBlank' } }] }
export const adv: GridAdvancedFilter = { join: 'and', items: [group, { columnKey: 'qty', filter: { kind: 'number', raw: '>=10', parsed: { mode: 'comparison', operator: '>=', value: 10 } } }] }
// @ts-expect-error join は 'and' | 'or' だけ
export const bad: GridAdvancedFilter = { join: 'xor', items: [] }
export const okUndefined: GridAdvancedFilterCondition = { columnKey: 'a', filter: { kind: 'text', value: 'x' }, not: undefined }
export function describeResult(r: GridPrintResult): string {
  const s: GridPrintStatus = r.status
  switch (s) {
    case 'opened': return `開いた ${r.rowCount}`
    case 'cancelled': return 'やめた'
    case 'tooMany': return '多い'
    case 'empty': return '空'
    case 'unavailable': return '使えない'
  }
}
export const opts: GridPrintOptions = { scope: 'selection', orientation: 'landscape', summary: false, title: undefined }
export function whereOf(q: ServerSideQuery): string {
  const a = q.advancedFilter
  return a ? a.join : 'none'
}
