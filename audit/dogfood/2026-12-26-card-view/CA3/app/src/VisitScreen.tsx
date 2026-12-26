import { createMemo, createSignal, createStore, onCleanup, reconcile, untrack, type Component } from 'solid-js'
import type { GridChangesSummary, GridColumn, SpreadsheetGridHandle, SpreadsheetGridProps } from '@ishibashi0112/spreadsheet-grid-solid'
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid-solid/locales/en'
import { createVisits, type Visit } from './data'
import { createMediaQuery, params } from './hooks'

const KINDS = [{ value: 'regular', label: '定期' }, { value: 'urgent', label: '緊急' }, { value: 'estimate', label: '見積' }]
export function VisitScreen(props: { Grid: Component<SpreadsheetGridProps<Visit>>; dark: boolean }) {
  const Grid = untrack(() => props.Grid)
  const [state, setState] = createStore<{ rows: Visit[] }>({ rows: createVisits() })
  const [en, setEn] = createSignal(params.get('lang') === 'en')
  const [rtl, setRtl] = createSignal(params.get('rtl') === '1')
  const mode = (params.get('mode') ?? 'tree') as 'tree' | 'group' | 'flat'
  const [grouped, setGrouped] = createSignal(mode === 'group')
  const [changes, setChanges] = createSignal(0)
  const phone = createMediaQuery('(max-width: 640px)')
  const [forced, setForced] = createSignal<'auto' | 'table' | 'cards'>((params.get('view') as 'auto') ?? 'auto')
  const view = () => (forced() === 'auto' ? (phone() ? 'cards' : 'table') : (forced() as 'table' | 'cards'))
  let grid: SpreadsheetGridHandle<Visit> | undefined
  const log = { rowsChange: 0, changes: [] as number[], pages: [] as number[] }
  const columns = createMemo<GridColumn<Visit>[]>(() => [
    { key: 'customer', title: en() ? 'Customer' : '訪問先', width: 200, editable: true, filterType: 'text' },
    { key: 'area', title: en() ? 'Area' : 'エリア', width: 120, rowGroup: grouped(), filterType: 'set' },
    { key: 'kind', title: en() ? 'Kind' : '種別', width: 100, editable: true, filterType: 'set', editor: { type: 'select', options: KINDS }, valueFormatter: ({ value }) => KINDS.find((k) => k.value === value)?.label ?? '' },
    { key: 'minutes', title: en() ? 'Minutes' : '時間(分)', width: 100, align: 'right', editable: true, filterType: 'number', aggFunc: 'sum', editor: { type: 'number', min: 0, max: 480, step: 15, integer: true }, validationMode: 'reject' },
    { key: 'date', title: en() ? 'Date' : '日付', width: 130, editable: true, filterType: 'dateSet', editor: { type: 'date' } },
    { key: 'done', title: en() ? 'Done' : '済', width: 70, editable: true, editor: { type: 'checkbox' } },
    { key: 'memo', title: en() ? 'Memo' : 'メモ', width: 220, editable: true, editor: { type: 'text', multiline: true } },
  ])
  ;(window as any).app = Object.assign((window as any).app ?? {}, {
    b: {
      grid: () => grid, rows: () => JSON.parse(JSON.stringify(state.rows)), log,
      patch: (id: string, p: Partial<Visit>) => setState((s) => { const r = s.rows.find((x) => x.id === id); if (r) Object.assign(r, p) }),
      remove: (id: string) => setState((s) => { const i = s.rows.findIndex((x) => x.id === id); if (i >= 0) s.rows.splice(i, 1) }),
      setEn, setRtl, setForced, setGrouped, changes: () => changes(),
    },
  })
  onCleanup(() => delete (window as any).app.b)
  return (
    <section class="screen" dir={rtl() ? 'rtl' : 'ltr'}>
      <div class="screen-tools">
        <div class="seg" role="group" aria-label="見せ方">
          <button type="button" aria-pressed={view() === 'cards' ? 'true' : 'false'} onClick={() => setForced('cards')}>{en() ? 'Cards' : 'カード'}</button>
          <button type="button" aria-pressed={view() === 'table' ? 'true' : 'false'} onClick={() => setForced('table')}>{en() ? 'Table' : '表'}</button>
        </div>
        <button type="button" onClick={() => setEn(!en())}>{en() ? '日本語' : 'English'}</button>
        <button type="button" onClick={() => setRtl(!rtl())}>RTL</button>
        <button type="button" onClick={() => grid?.undo()}>{en() ? 'Undo' : '元に戻す'}</button>
        <button type="button" onClick={() => grid?.redo()}>{en() ? 'Redo' : 'やり直す'}</button>
        <span class="count">{changes()}</span>
      </div>
      <div class="grid-area">
        <Grid
          ref={(h) => (grid = h)}
          rows={state.rows}
          columns={columns()}
          onRowsChange={(next) => { log.rowsChange++; setState((s) => { reconcile(next, 'id')(s.rows) }) }}
          rowKeyGetter={(r) => r.id}
          treeData={mode === 'tree' ? { getParentKey: (r) => r.parentId, column: 'customer' } : undefined}
          pagination={{ pageSize: Number(params.get('ps') ?? 20) }}
          onPageChange={(p) => { log.pages.push(p.page) }}
          view={view()}
          cardView={{ title: 'customer', subtitle: ['date', 'kind'], value: 'minutes', ...(params.get('form') === 'grid' ? { form: 'grid' as const } : {}) }}
          trackChanges
          onChangesChange={(c: GridChangesSummary) => { setChanges(c.rowCount); log.changes.push(c.rowCount) }}
          localeText={en() ? localeTextEn : undefined}
          enableGlobalFilter
          enableRowSelection={params.get('sel') === '1'}
          height="100%"
          theme={props.dark ? 'dark' : 'light'}
        />
      </div>
    </section>
  )
}