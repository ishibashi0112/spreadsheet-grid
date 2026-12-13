import { numberFormatter, type GridColumn, type GridRowValidationResult } from '@ishibashi0112/spreadsheet-grid-solid'
import { LOCATIONS, RESULTS, type Inspection } from './data'

const toOptions = (values: readonly string[]) => values.map((value) => ({ value, label: value }))

export const columns: GridColumn<Inspection>[] = [
  { key: 'code', title: '設備番号', width: 110, pinned: 'left', editable: false, filterType: 'text' },
  { key: 'name', title: '設備名', width: 170, editable: true, filterType: 'text' },
  {
    key: 'location',
    title: '場所',
    width: 100,
    editable: true,
    editor: { type: 'select', options: toOptions(LOCATIONS) },
    filterType: 'set',
  },
  { key: 'date', title: '点検日', width: 120, editable: true, editor: { type: 'date' }, filterType: 'dateSet' },
  {
    key: 'result',
    title: '結果',
    width: 104,
    editable: true,
    editor: { type: 'select', options: toOptions(RESULTS) },
    filterType: 'set',
    conditionalFormat: { chips: { 良: 'good', 要注意: 'warning', 不良: 'critical' } },
  },
  {
    key: 'value',
    title: '測定値',
    width: 100,
    align: 'right',
    editable: true,
    editor: { type: 'number', min: 0, max: 1000, step: 0.1 },
    valueFormatter: numberFormatter({ maximumFractionDigits: 1 }),
    filterType: 'number',
  },
  { key: 'inspector', title: '点検者', width: 110, editable: true, filterType: 'text' },
  {
    key: 'note',
    title: '所見',
    width: 320,
    minWidth: 200,
    flex: 1,
    editable: true,
    editor: { type: 'text', multiline: true },
    wrapText: true,
    filterType: 'text',
  },
]

// 所見が長い行と「不良」の行は高くする
export const getRowHeightNormal = (row: Inspection) => {
  const len = row.note.length
  let height: number | undefined = len > 60 ? 96 : len > 24 ? 60 : undefined
  if (row.result === '不良') height = Math.max(height ?? 0, 72)
  return height
}
// 詰めた表示: 「不良」の行だけ少し高く
export const getRowHeightCompact = (row: Inspection) => (row.result === '不良' ? 48 : undefined)

const today = '2026-12-13'

export const validateRow = (row: Inspection): GridRowValidationResult => {
  if (row.result === '不良' && !row.note.trim()) return { note: '結果が「不良」のときは所見を書いてください' }
  if (!row.name.trim()) return { name: '設備名は必須です' }
  if (row.date > today) return '点検日は今日より後にできません'
  return undefined
}
