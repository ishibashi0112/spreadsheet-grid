import type React from "react"
import { useCallback, useRef, useState } from 'react'
import {
  SpreadsheetGrid, type GridColumn, type GridSelectEditorOption, type SpreadsheetGridHandle, type SpreadsheetGridProps,
} from '@ishibashi0112/spreadsheet-grid'
import { Block1, PEOPLE as GUIDE_PEOPLE, type Task as GuideTask } from './guide/Block1'
import { ownerColumn as nameColumn } from './guide/Block2'
import { displayColumns } from './guide/Block3'
import { noteColumns, type NoteRow } from './guide/Block4'

const w = window as unknown as Record<string, unknown>

/** 表 1 つ分の状態。確かめのスクリプトから読めるよう window に出す */
function Demo<T extends { id: number }>(props: Omit<SpreadsheetGridProps<T>, 'rows'> & { initial: T[] }) {
  const { initial, ...rest } = props
  const [rows, setRows] = useState(initial)
  const ref = useRef<SpreadsheetGridHandle<T>>(null)
  w.rows = rows
  w.setRows = setRows
  w.grid = ref
  const skipped = useCallback((p: { cells: readonly { columnKey: string; text: string; reason: string; message?: string | undefined }[] }) => {
    ;(w.skipped as unknown[]).push(p.cells.map((c) => ({ key: c.columnKey, text: c.text, reason: c.reason, message: c.message })))
  }, [])
  return (
    <SpreadsheetGrid<T> ref={ref} rows={rows} onRowsChange={setRows} rowKeyGetter={(row) => row.id} onPasteSkipped={skipped} height={420} {...rest} />
  )
}

// ---- 本番のタスクボード: ガイドのコードに dept と description を足した形 ----
type Person = { id: number; name: string; dept: string }
type Task = { id: number; title: string; owner: Person | null; reviewer: Person | null }
const PEOPLE: Person[] = [
  { id: 1, name: '田中', dept: '営業' },
  { id: 2, name: '佐藤', dept: '開発' },
  { id: 3, name: '青木', dept: '総務' },
  { id: 4, name: '田中', dept: '開発' },
  { id: 10, name: '井上', dept: '開発' },
]
const OPTIONS: GridSelectEditorOption[] = PEOPLE.map((p) => ({ value: String(p.id), label: p.name, description: p.dept }))
const person = (key: 'owner' | 'reviewer', title: string): GridColumn<Task> => ({
  key, title, width: 140, editable: true, filterType: 'set',
  // 担当は検索つき(description が出る)、確認はガイドのまま(search なし)
  editor: { type: 'select', options: OPTIONS, clipboard: 'label', search: true },
  filterOptions: OPTIONS,
  getValue: (row) => String(row[key]?.id ?? ''),
  setValue: (row, value) => {
    if (value === '' || value == null) return { ...row, [key]: null }
    const owner = PEOPLE.find((p) => String(p.id) === value)
    return owner ? { ...row, [key]: owner } : row
  },
  valueFormatter: ({ value }) => PEOPLE.find((p) => String(p.id) === value)?.name ?? '',
})
const boardColumns: GridColumn<Task>[] = [
  { key: 'title', title: '件名', width: 200, editable: true },
  person('owner', '担当'),
  person('reviewer', '確認'),
]
const at = (i: number) => PEOPLE[i]!
const BOARD: Task[] = [
  { id: 1, title: '見積の作成', owner: at(0), reviewer: at(1) },
  { id: 2, title: '画面の設計', owner: at(1), reviewer: null },
  { id: 3, title: '棚卸し', owner: at(2), reviewer: at(3) },
  { id: 4, title: '不具合の調査', owner: at(3), reviewer: at(0) },
  { id: 5, title: '請求の確認', owner: null, reviewer: null },
  { id: 6, title: '採用の面接', owner: at(4), reviewer: at(2) },
]
function Board() {
  const [sent, setSent] = useState('')
  return (
    <>
      <button id="save" onClick={() => {
        const changes = (w.grid as { current: SpreadsheetGridHandle<Task> }).current.getChanges()
        setSent(JSON.stringify(changes.rows.map((c) => ({ id: c.row.id, owner: c.row.owner, reviewer: c.row.reviewer }))))
      }}>保存</button>
      <Demo<Task> initial={BOARD} columns={boardColumns} globalFilterMatch="both" trackChanges find fillHandle multiRangeSelection />
      <pre id="sent">{sent}</pre>
    </>
  )
}

const g = (i: number) => GUIDE_PEOPLE[i]!
const GUIDE_ROWS: GuideTask[] = [
  { id: 1, title: 'A', owner: g(0) }, { id: 2, title: 'B', owner: g(1) }, { id: 3, title: 'C', owner: g(2) }, { id: 4, title: 'D', owner: null },
]
function Verbatim1() {
  const [rows, setRows] = useState(GUIDE_ROWS)
  w.rows = rows
  return <Block1 rows={rows} setRows={setRows} />
}
const title: GridColumn<GuideTask> = { key: 'title', title: '件名', width: 160 }
const NOTES: NoteRow[] = [{ id: 1, note: { id: 9, text: 'メモ' } }, { id: 2, note: 'ふつうの文字' }, { id: 3, note: { id: 8, text: 'x' } }]

const views: Record<string, () => React.JSX.Element> = {
  board: () => <Board />,
  b1: () => <Verbatim1 />,
  b2: () => <Demo<GuideTask> initial={GUIDE_ROWS} columns={[title, nameColumn]} />,
  b2f: () => <Demo<GuideTask> initial={GUIDE_ROWS} columns={[title, { ...nameColumn, filterType: 'set' }]} />,
  b3: () => <Demo<GuideTask> initial={GUIDE_ROWS} columns={[title, ...displayColumns]} />,
  b3f: () => (
    <Demo<GuideTask> initial={GUIDE_ROWS} columns={[title, { key: 'owner', title: '担当', width: 140, editable: false, valueFormatter: ({ row }) => row?.owner?.name ?? '' }]} />
  ),
  b4: () => <Demo<NoteRow> initial={NOTES} columns={[{ key: 'id', title: '#', width: 60 }, ...noteColumns]} />,
}
w.skipped = []
export function App() {
  const v = new URLSearchParams(location.search).get('v') ?? 'board'
  const View = views[v]!
  return <main><h1>{v}</h1><View /></main>
}
