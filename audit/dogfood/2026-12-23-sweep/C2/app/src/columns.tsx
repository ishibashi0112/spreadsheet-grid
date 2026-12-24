import type { GridColumn, GridColumnGroup, GridSelectEditorOption } from '@ishibashi0112/spreadsheet-grid-solid'
import { PEOPLE, SITES, STATUS, TAGS, VENDORS, type Equip } from './data'
import { CostFilter, StatusFilter } from './slots'

const opts = (v: readonly string[]): GridSelectEditorOption[] => v.map((x) => ({ value: x, label: x }))
const OWNER_OPTIONS: GridSelectEditorOption[] = PEOPLE.map((p) => ({ value: String(p.id), label: p.name, description: p.team, data: { color: p.color, team: p.team } }))
const SITE_OPTIONS = opts(SITES)
const TAG_OPTIONS = opts(TAGS)
const STATUS_OPTIONS = Object.entries(STATUS).map(([value, label]) => ({ value, label }))

export const baseColumns = (): GridColumn<Equip>[] => [
  { key: 'code', title: '管理番号', width: 100, pinned: 'left', editable: false, filterType: 'text', aggFunc: 'count' },
  { key: 'name', title: '設備名', width: 170, editable: true, filterType: 'text' },
  { key: 'site', title: '拠点', width: 90, editable: true, editor: { type: 'select', options: SITE_OPTIONS }, filterType: 'set' },
  {
    // ガイド object-values「候補から選ばせる」
    key: 'owner', title: '担当', width: 120, editable: true, editor: { type: 'select', options: OWNER_OPTIONS, clipboard: 'label', search: true }, filterType: 'set', filterOptions: OWNER_OPTIONS,
    getValue: (row) => String(row.owner?.id ?? ''),
    setValue: (row, value) => {
      if (value === '' || value == null) return { ...row, owner: null }
      const p = PEOPLE.find((x) => String(x.id) === value)
      return p ? { ...row, owner: { id: p.id, name: p.name } } : row
    },
    valueFormatter: ({ value }) => PEOPLE.find((x) => String(x.id) === value)?.name ?? '',
    ai: { read: (row) => (row.owner ? `${row.owner.name}(${row.owner.id})` : '') },
  },
  // setValue の無いオブジェクトの列(守られるはず)
  { key: 'vendor', title: '業者', width: 110, editable: true, valueFormatter: ({ value }) => (value as { name?: string } | null)?.name ?? '' },
  { key: 'tags', title: '分類', width: 170, editable: true, editor: { type: 'select', multiple: true, options: TAG_OPTIONS }, filterType: 'set' },
  { key: 'nextDate', title: '次回点検', width: 120, editable: true, editor: { type: 'date' }, filterType: 'dateSet' },
  { key: 'visitAt', title: '訪問', width: 160, editable: true, editor: { type: 'datetime' } },
  { key: 'startAt', title: '開始', width: 80, editable: true, editor: { type: 'time', picker: 'list', step: 30 } },
  { key: 'hours', title: '稼働時間', width: 110, align: 'right', editable: true, editor: { type: 'number', min: 0 }, filterType: 'number', aggFunc: 'sum', conditionalFormat: { dataBar: {} } },
  {
    key: 'cost', title: '費用', width: 110, align: 'right', editable: true, editor: { type: 'number' }, aggFunc: 'sum', filterType: 'custom', conditionalFormat: { colorScale: {} },
    valueFormatter: ({ value }) => (value == null || value === '' ? '' : `¥${Number(value).toLocaleString('ja-JP')}`),
    filterFn: (row, f) => (row.cost ?? 0) >= (f as unknown as { value: number }).value, filterValueFormatter: (v) => `≥ ${String(v)}`,
    renderFilter: (ctx) => <CostFilter ctx={ctx} />,
    ai: { hint: '円', filter: { description: 'この金額以上', schema: { type: 'number' } } },
  },
  {
    key: 'status', title: '状態', width: 100, editable: true, editor: { type: 'select', options: STATUS_OPTIONS },
    filterType: 'custom', collectFilterOptions: true, filterFn: (row, f) => (f as unknown as { value: string[] }).value.includes(row.status), filterValueFormatter: (v) => (v as string[]).map((x) => STATUS[x as 'ok']).join('・'),
    renderFilter: (ctx) => <StatusFilter ctx={ctx} />,
    renderCell: (ctx) => <span class={`badge ${ctx.row.status}`} data-badge>{STATUS[ctx.row.status] ?? String(ctx.value)}</span>,
    ai: { read: (row) => STATUS[row.status] },
  },
  { key: 'memo', title: '備考', width: 200, editable: true, filterType: 'text' },
]
export const columnGroups: GridColumnGroup[] = [
  { key: 'who', title: '担当と業者', children: ['owner', 'vendor', 'tags'], collapsible: { keep: ['owner'] } },
  { key: 'when', title: '予定', children: ['nextDate', 'visitAt', 'startAt'], collapsible: true },
  { key: 'num', title: '実績', children: ['hours', 'cost'] },
]
export { VENDORS }
