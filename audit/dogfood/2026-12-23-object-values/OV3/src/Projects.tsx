import { createSignal, createStore, reconcile } from 'solid-js'
import { SpreadsheetGrid, type GridColumn, type GridSelectEditorOption } from '@ishibashi0112/spreadsheet-grid-solid'
import { noteColumns } from './guide/Fragments'
import { common, expose, makeProjects, type Person, type Project } from './support'

const TAGS: GridSelectEditorOption[] = [
  { value: 'ts', label: 'TypeScript' },
  { value: 'react', label: 'React' },
  { value: 'go', label: 'Go' },
]
const nameOf = (value: unknown) => (value as Person | null)?.name ?? ''

// getValue / setValue を書かず、表示だけ valueFormatter / renderCell で作った列
const plainColumns: GridColumn<Project>[] = [
  { key: 'title', title: 'Title', width: 110 },
  { key: 'owner', title: 'Owner', width: 100, valueFormatter: ({ value }) => nameOf(value) },
  { key: 'lead', title: 'Lead', width: 90, renderCell: (ctx) => <b class="lead">{nameOf(ctx.value)}</b> },
  ...noteColumns,
  { key: 'memo', title: 'Memo', width: 110 },
  {
    key: 'due',
    title: 'Due',
    width: 120,
    editor: { type: 'date' },
    valueFormatter: ({ value }) => (value instanceof Date ? value.toLocaleDateString('sv') : String(value ?? '')),
  },
  { key: 'tags', title: 'Tags', width: 150, filterType: 'set', editor: { type: 'select', multiple: true, options: TAGS } },
  { key: 'qty', title: 'Qty', width: 80, align: 'right', editor: { type: 'number' } },
]

// 同じ名前の人がいる選択の列(ガイドの勧める形 + description)
const MEMBERS: Person[] = [
  { id: 1, name: 'Tanaka' },
  { id: 9, name: 'Tanaka' },
  { id: 2, name: 'Sato' },
  { id: 3, name: 'Aoki' },
]
const MEMBER_OPTIONS: GridSelectEditorOption[] = MEMBERS.map((person) => ({
  value: String(person.id),
  label: person.name,
  description: person.id === 9 ? 'Osaka' : 'Tokyo',
}))
const selectColumns: GridColumn<Project>[] = plainColumns.map((column) =>
  column.key !== 'owner'
    ? column
    : {
        key: 'owner',
        title: 'Owner',
        width: 100,
        editor: { type: 'select', options: MEMBER_OPTIONS, clipboard: 'label', search: true },
        filterType: 'set', // ガイドには無い。無いとフィルターの画面が出ない
        filterOptions: MEMBER_OPTIONS,
        getValue: (row) => String(row.owner?.id ?? ''),
        setValue: (row, value) => {
          if (value === '' || value == null) return { ...row, owner: null }
          const owner = MEMBERS.find((person) => String(person.id) === value)
          return owner ? { ...row, owner } : row
        },
        valueFormatter: ({ value }) => MEMBERS.find((person) => String(person.id) === value)?.name ?? '',
      },
)

function SignalGrid(props: { columns: GridColumn<Project>[] }) {
  const [rows, setRows] = createSignal<Project[]>(makeProjects())
  expose({ rows })
  return (
    <SpreadsheetGrid
      ref={(grid) => expose({ grid: grid as never })}
      rows={rows()}
      onRowsChange={(next) => {
        expose({ changes: (window as unknown as { probe: { changes: number } }).probe.changes + 1 })
        setRows(next)
      }}
      columns={props.columns}
      rowKeyGetter={(row) => row.id}
      {...common()}
    />
  )
}
export const Plain = () => <SignalGrid columns={plainColumns} />
export const Select = () => <SignalGrid columns={selectColumns} />

// README の書き方どおり、行を store で持つ
function StoreGrid(props: { columns: GridColumn<Project>[] }) {
  const [state, setState] = createStore({ rows: makeProjects() })
  expose({ rows: () => state.rows })
  return (
    <SpreadsheetGrid
      ref={(grid) => expose({ grid: grid as never })}
      rows={state.rows}
      onRowsChange={(next) => setState((s) => { reconcile(next, 'id')(s.rows) })}
      columns={props.columns}
      rowKeyGetter={(row) => row.id}
      {...common()}
    />
  )
}
export const Store = () => <StoreGrid columns={plainColumns} />
export const StoreSelect = () => <StoreGrid columns={selectColumns} />
