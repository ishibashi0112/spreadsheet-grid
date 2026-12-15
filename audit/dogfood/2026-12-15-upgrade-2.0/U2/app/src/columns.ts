import { numberFormatter, type GridColumn } from '@ishibashi0112/spreadsheet-grid-solid'
import { LOCATIONS, RESULTS, type Inspection } from './data'

const toOptions = (values: readonly string[]) => values.map((value) => ({ value, label: value }))

export const columns: GridColumn<Inspection>[] = [
  { key: 'equipNo', title: '設備番号', width: 110, pinned: 'left', filterType: 'text' },
  { key: 'equipName', title: '設備名', width: 170, editable: true, filterType: 'text' },
  {
    key: 'location',
    title: '場所',
    width: 110,
    editable: true,
    editor: { type: 'select', options: toOptions(LOCATIONS) },
    filterType: 'set',
  },
  { key: 'inspectedAt', title: '点検日', width: 130, editable: true, editor: { type: 'date' }, filterType: 'dateSet' },
  {
    key: 'result',
    title: '結果',
    width: 100,
    editable: true,
    editor: { type: 'select', options: toOptions(RESULTS) },
    filterType: 'set',
    conditionalFormat: { chips: { 良好: 'good', 要注意: 'warning', 不良: 'critical' } },
  },
  {
    key: 'measured',
    title: '測定値',
    width: 110,
    align: 'right',
    editable: true,
    editor: { type: 'number' },
    valueFormatter: numberFormatter({ maximumFractionDigits: 1 }),
    filterType: 'number',
    aggFunc: 'avg',
  },
  { key: 'note', title: '所見', width: 220, editable: true, filterType: 'text' },
  { key: 'done', title: '済', width: 60, editable: true, editor: { type: 'checkbox' }, filterType: 'set' },
]

// 1.x と同じ動きにする列(date のエディタはブラウザの日付の入力欄)
export const legacyColumns: GridColumn<Inspection>[] = columns.map((c) =>
  c.key === 'inspectedAt' ? { ...c, editor: { type: 'date', picker: 'native' } } : c,
)
