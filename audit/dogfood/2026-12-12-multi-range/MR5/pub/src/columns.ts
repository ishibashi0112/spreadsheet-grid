// 列の定義(React 版の比較アプリへも sed で写す)
import { numberFormatter, type GridColumn, type GridColumnGroup } from '@ishibashi0112/spreadsheet-grid-solid'
import { MONTH_CODES, SLOTS, STORES, type MonthRow, type Shift } from './data'

const toOptions = (values: readonly string[]) => values.map((value) => ({ value, label: value }))

export const shiftColumns: GridColumn<Shift>[] = [
  { key: 'id', title: 'シフト番号', width: 100, pinned: 'left', editable: false, filterType: 'text' },
  { key: 'date', title: '日付', width: 120, editable: true, editor: { type: 'date' }, filterType: 'dateSet' },
  {
    key: 'store',
    title: '店舗',
    width: 100,
    editable: true,
    editor: { type: 'select', options: toOptions(STORES) },
    filterType: 'set',
  },
  { key: 'staff', title: '担当', width: 120, editable: true, filterType: 'text' },
  {
    key: 'slot',
    title: '時間帯',
    width: 90,
    editable: true,
    editor: { type: 'select', options: toOptions(SLOTS) },
    filterType: 'set',
  },
  {
    key: 'hours',
    title: '時間',
    width: 80,
    align: 'right',
    editable: true,
    editor: { type: 'number', min: 0, max: 12, step: 0.5 },
    validate: ({ value }) => value === null || (Number(value) >= 0 && Number(value) <= 12) || '0〜12 で入力してください',
    valueFormatter: numberFormatter({ maximumFractionDigits: 1 }),
    filterType: 'number',
    aggFunc: 'sum',
  },
  { key: 'memo', title: 'メモ', width: 200, minWidth: 160, flex: 1, editable: true, filterType: 'text' },
]

const WEEKDAY = ['日', '月', '火', '水', '木', '金', '土']
// 2026-12-01 は火曜日
const dayTitle = (d: number) => `${d}(${WEEKDAY[(1 + d) % 7]})`

export const monthColumns: GridColumn<MonthRow>[] = [
  { key: 'staff', title: '担当', width: 110, pinned: 'left', editable: false },
  {
    key: 'store',
    title: '店舗',
    width: 80,
    pinned: 'left',
    editable: true,
    editor: { type: 'select', options: toOptions(STORES) },
  },
  ...Array.from({ length: 31 }, (_, i): GridColumn<MonthRow> => {
    const d = i + 1
    return {
      key: `d${d}`,
      title: dayTitle(d),
      width: 56,
      align: 'center',
      editable: true,
      editor: { type: 'select', options: toOptions(MONTH_CODES) },
      conditionalFormat: { chips: { 早: 'info', 中: 'good', 遅: 'warning', 夜: 'critical', 休: 'neutral' } },
    }
  }),
]

// 週ごとの列のグループ(12/1 火 〜)
export const monthGroups: GridColumnGroup[] = [
  { key: 'w1', title: '第 1 週', children: ['d1', 'd2', 'd3', 'd4', 'd5', 'd6'] },
  { key: 'w2', title: '第 2 週', children: ['d7', 'd8', 'd9', 'd10', 'd11', 'd12', 'd13'] },
  { key: 'w3', title: '第 3 週', children: ['d14', 'd15', 'd16', 'd17', 'd18', 'd19', 'd20'] },
  { key: 'w4', title: '第 4 週', children: ['d21', 'd22', 'd23', 'd24', 'd25', 'd26', 'd27'] },
  { key: 'w5', title: '第 5 週', children: ['d28', 'd29', 'd30', 'd31'] },
]
