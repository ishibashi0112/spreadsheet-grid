import type { GridAdvancedFilter, GridAdvancedFilterGroup, GridAdvancedFilterCondition, GridPrintOptions, GridPrintResult, GridStatePatch } from '@ishibashi0112/spreadsheet-grid-solid'

// 場所が研究棟 かつ (結果が不良 または 所見が空白でない) かつ 設備名がポンプを含まない
export const filter: GridAdvancedFilter = {
  join: 'and',
  items: [
    { columnKey: 'location', filter: { kind: 'set', values: ['研究棟'] } },
    { join: 'or', items: [
      { columnKey: 'result', filter: { kind: 'set', values: ['不良'] } },
      { columnKey: 'note', filter: { kind: 'text', value: '', mode: 'notBlank' } },
    ] },
    { columnKey: 'equipName', filter: { kind: 'text', value: 'ポンプ' }, not: true },
  ],
}
export const toWhere = (group: GridAdvancedFilterGroup): string =>
  group.items.map((item) => ('items' in item ? `(${toWhere(item)})` : `${item.not ? 'NOT ' : ''}${item.columnKey}`)).join(group.join === 'or' ? ' OR ' : ' AND ')
export const cond: GridAdvancedFilterCondition = { columnKey: 'measured', filter: { kind: 'number', raw: '>=1', parsed: { mode: 'comparison', operator: '>=', value: 1 } } }
export const opts: GridPrintOptions = { scope: 'page', orientation: 'landscape', summary: false, columns: ['equipNo'], title: undefined }
export const check = (r: GridPrintResult) => (r.status === 'tooMany' ? r.rowCount : 0)
export const patch: GridStatePatch = { filters: { advancedFilter: null } }
// 3 段目のまとまりは型で止まるか
export const deep: GridAdvancedFilter = { join: 'and', items: [{ join: 'or', items: [{ join: 'and', items: [] }] }] }
// 間違った join
// @ts-expect-error
export const bad: GridAdvancedFilter = { join: 'xor', items: [] }
