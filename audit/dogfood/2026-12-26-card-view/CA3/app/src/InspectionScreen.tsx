import { createMemo, createSignal, For, onCleanup, Show, untrack, type Component } from 'solid-js'
import {
  numberFormatter,
  type GridCardViewOptions,
  type GridChangesSummary,
  type GridColumn,
  type SpreadsheetGridHandle,
  type SpreadsheetGridProps,
} from '@ishibashi0112/spreadsheet-grid-solid'
import { createInspections, PLACES, STAFF, STATUSES, type Inspection } from './data'
import { createMediaQuery, params } from './hooks'

type GridComponent = Component<SpreadsheetGridProps<Inspection>>

const baseColumns: GridColumn<Inspection>[] = [
  { key: 'name', title: '設備名', width: 160, editable: true, filterType: 'text', validate: ({ value }) => (String(value ?? '').trim() !== '' ? true : '設備名を入れてください'), validationMode: 'reject' },
  { key: 'place', title: '場所', width: 150, editable: true, filterType: 'set', editor: { type: 'select', search: true, options: PLACES.map((p) => ({ value: p, label: p })) } },
  { key: 'status', title: '状態', width: 110, editable: true, filterType: 'set', editor: { type: 'select', options: STATUSES }, valueFormatter: ({ value }) => STATUSES.find((s) => s.value === value)?.label ?? '', conditionalFormat: { chips: { ok: 'good', watch: 'warning', repair: 'critical' } } },
  { key: 'measure', title: '測定値', width: 110, align: 'right', editable: true, filterType: 'number', editor: { type: 'number', min: 0, max: 100, step: 0.1 }, valueFormatter: numberFormatter({ maximumFractionDigits: 1 }), validationMode: 'reject' },
  { key: 'checkedAt', title: '点検日時', width: 170, editable: true, filterType: 'dateSet', editor: { type: 'datetime', defaultTime: '09:00', timeInput: true } },
  { key: 'nextDate', title: '次回の日付', width: 130, editable: true, filterType: 'dateSet', editor: { type: 'date' } },
  { key: 'nextTime', title: '時刻', width: 90, editable: true, editor: { type: 'time', step: 30 } },
  { key: 'staff', title: '担当', width: 200, editable: true, filterType: 'set', editor: { type: 'select', multiple: true, search: true, options: STAFF } },
  { key: 'abnormal', title: '異常あり', width: 90, editable: true, editor: { type: 'checkbox' } },
  { key: 'note', title: '所見', width: 240, editable: true, editor: { type: 'text', multiline: true } },
  { key: 'owner', title: '管理部署', width: 140, editable: true, valueFormatter: ({ value }) => (value as { name: string } | null)?.name ?? '' },
]

export function InspectionScreen(props: { Grid: GridComponent; dark: boolean }) {
  const Grid = untrack(() => props.Grid)
  const n = Number(params.get('rows') ?? 300)
  const [rows, setRows] = createSignal<Inspection[]>(createInspections(n))
  const [readOnly, setReadOnly] = createSignal(false)
  const [colSet, setColSet] = createSignal<'all' | 'noStaff' | 'wide' | 'one' | 'nextNumber'>((params.get('cols') as 'all') ?? 'all')
  const [locked, setLocked] = createSignal<ReadonlySet<string>>(new Set())
  const [place, setPlace] = createSignal('')
  const [changes, setChanges] = createSignal(0)
  const [shown, setShown] = createSignal(true)
  const phone = createMediaQuery('(max-width: 640px)')
  const [forced, setForced] = createSignal<'auto' | 'table' | 'cards'>((params.get('view') as 'auto') ?? 'auto')
  const view = () => (forced() === 'auto' ? (phone() ? 'cards' : 'table') : (forced() as 'table' | 'cards'))
  let grid: SpreadsheetGridHandle<Inspection> | undefined
  const log = { rowsChange: 0, changes: [] as number[], saved: [] as unknown[] }

  const columns = createMemo<GridColumn<Inspection>[]>(() => {
    const s = colSet()
    if (s === 'noStaff') return baseColumns.filter((c) => c.key !== 'staff' && c.key !== 'measure')
    if (s === 'one') return baseColumns.slice(0, 1)
    if (s === 'nextNumber') return baseColumns.map((c) => (c.key === 'measure' ? { ...c, title: '測定値(新)', editor: { type: 'number' as const, min: 0, max: 500 } } : c))
    if (s === 'wide') return [...baseColumns, ...Array.from({ length: 50 }, (_, i): GridColumn<Inspection> => ({ key: `x${i}`, title: `予備 ${i + 1}`, width: 80, getValue: (r) => r.id * 100 + i }))]
    return baseColumns
  })
  const visible = createMemo(() => (place() === '' ? rows() : rows().filter((r) => r.place === place())))
  // 場所で絞った表の編集は、元の行へ戻す
  const onRowsChange = (next: Inspection[]) => {
    log.rowsChange++
    if (place() === '') setRows(next)
    else {
      const map = new Map(next.map((r) => [r.id, r]))
      setRows((all) => all.map((r) => map.get(r.id) ?? r))
    }
  }
  const custom = params.get('card') === '1'
  const cardView = createMemo<GridCardViewOptions<Inspection>>(() => ({
    title: 'name',
    subtitle: ['place', 'nextDate'],
    value: 'status',
    ...(params.get('details') === '1' ? { details: ['staff', 'note'], cardHeight: 124 } : {}),
    ...(params.get('form') === 'grid' ? { form: 'grid' as const } : {}),
    ...(custom
      ? {
          cardHeight: 96,
          renderCard: (card) => (
            <div class="insp-card" data-id={card.row.id}>
              <div class="insp-card-head">
                <strong>{card.row.name}</strong>
                <span class="insp-card-status">{card.cell('status')}</span>
              </div>
              <div class="insp-card-sub">
                {card.text('place')} ・ {card.text('measure')}
              </div>
              <div class="insp-card-sub">
                <Show when={card.row.abnormal} fallback={<span>異常なし</span>}>
                  <span class="insp-alert">異常あり</span>
                </Show>
                <For each={card.row.staff}>{(s) => <em>{STAFF.find((x) => x.value === s)?.label}</em>}</For>
              </div>
            </div>
          ),
        }
      : {}),
    fields: params.get('fields') === '0' ? undefined : [
      { title: '今回の点検', columns: ['status', 'measure', 'checkedAt', 'abnormal', 'staff', 'note'] },
      { title: '次回', columns: ['nextDate', 'nextTime'] },
      { title: '設備', columns: ['name', 'place', 'owner'] },
    ],
  }))
  const save = () => {
    const c = grid?.getChanges()
    log.saved.push(c)
    if (c) grid?.markChangesSaved(c)
  }
  ;(window as any).app = Object.assign((window as any).app ?? {}, {
    a: {
      grid: () => grid,
      rows: () => JSON.parse(JSON.stringify(rows())),
      log,
      patch: (id: number, p: Partial<Inspection>) => setRows((all) => all.map((r) => (r.id === id ? { ...r, ...p } : r))),
      remove: (id: number) => setRows((all) => all.filter((r) => r.id !== id)),
      reverse: () => setRows((all) => [...all].reverse()),
      prepend: (k: number) => setRows((all) => [...createInspections(k).map((r, i) => ({ ...r, id: 100000 + i, name: `追加 ${i}` })), ...all]),
      clear: () => setRows([]),
      setReadOnly, setColSet, setForced, setPlace, setShown,
      lock: (...k: string[]) => setLocked(new Set(k)),
      changes: () => changes(),
    },
  })
  onCleanup(() => delete (window as any).app.a)

  return (
    <section class="screen">
      <div class="screen-tools">
        <div class="seg" role="group" aria-label="見せ方">
          <button type="button" aria-pressed={view() === 'cards' ? 'true' : 'false'} onClick={() => setForced('cards')}>カード</button>
          <button type="button" aria-pressed={view() === 'table' ? 'true' : 'false'} onClick={() => setForced('table')}>表</button>
        </div>
        <select aria-label="場所で絞る" value={place()} onChange={(e) => setPlace(e.currentTarget.value)}>
          <option value="">すべての場所</option>
          <For each={PLACES}>{(p) => <option value={p}>{p}</option>}</For>
        </select>
        <button type="button" onClick={() => grid?.undo()}>元に戻す</button>
        <button type="button" onClick={() => grid?.redo()}>やり直す</button>
        <button type="button" class="primary" onClick={save}>保存 {changes()} 件</button>
      </div>
      <div class="grid-area">
        <Show when={shown()} fallback={<p>表を外しました</p>}>
          <Grid
            ref={(h) => (grid = h)}
            rows={visible()}
            columns={columns()}
            onRowsChange={onRowsChange}
            rowKeyGetter={(r) => r.id}
            view={view()}
            cardView={cardView()}
            readOnly={readOnly()}
            canEditCell={(_ri, _ci, _row, column) => !locked().has(column.key)}
            validateRow={params.get('vrow') === '0' ? undefined : (row) => (row.status === 'repair' && row.note.trim() === '' ? { note: '要修理のときは所見を書いてください' } : null)}
            editMode={params.get('vrow') === '0' ? 'cell' : 'row'}
            trackChanges
            onChangesChange={(c: GridChangesSummary) => { setChanges(c.rowCount); log.changes.push(c.rowCount) }}
            enableGlobalFilter
            enableRowSelection={params.get('sel') === '1'}
            find
            height="100%"
            theme={props.dark ? 'dark' : 'light'}
          />
        </Show>
      </div>
    </section>
  )
}