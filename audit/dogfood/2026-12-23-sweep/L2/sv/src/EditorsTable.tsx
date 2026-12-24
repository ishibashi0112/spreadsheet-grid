// エディタの種類(後から読む機能: selectSearch / multiSelect / dateTimeEditors)の表
import { createSignal } from 'solid-js'
import { SpreadsheetGrid, type GridColumn } from '@ishibashi0112/spreadsheet-grid-solid/lazy'
import '@ishibashi0112/spreadsheet-grid-solid/style.css'
import { CATEGORIES, STATUSES } from './data'

type Row = { id: number; cat: string; tags: string[]; time: string; at: string; day: string }
const opts = (v: readonly string[]) => v.map((value) => ({ value, label: value }))
const columns: GridColumn<Row>[] = [
  { key: 'cat', title: '検索つき', width: 140, editable: true, editor: { type: 'select', options: opts(CATEGORIES), search: true } },
  { key: 'tags', title: '複数', width: 200, editable: true, editor: { type: 'select', options: opts(STATUSES), multiple: true } },
  { key: 'time', title: '時刻', width: 100, editable: true, editor: { type: 'time' } },
  { key: 'at', title: '日時', width: 170, editable: true, editor: { type: 'datetime' } },
  { key: 'day', title: '日付(native)', width: 140, editable: true, editor: { type: 'date', picker: 'native' } },
]
export function EditorsTable() {
  const [rows, setRows] = createSignal<Row[]>(
    Array.from({ length: 50 }, (_, i) => ({ id: i + 1, cat: CATEGORIES[i % 5], tags: [STATUSES[i % 3]], time: '09:30', at: '2026-12-01T10:00', day: '2026-12-01' })),
  )
  ;(window as any).__editors = { rows }
  return (
    <div class="app">
      <div class="grid-area">
        <SpreadsheetGrid
          ref={(h) => ((window as any).__grid = h)}
          rows={rows()}
          columns={columns}
          onRowsChange={setRows}
          rowKeyGetter={(r) => r.id}
          height="100%"
          theme="light"
        />
      </div>
    </div>
  )
}