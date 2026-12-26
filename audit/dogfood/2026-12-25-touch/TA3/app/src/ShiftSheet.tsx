import { createMemo, createSignal, Show } from 'solid-js'
import {
  SpreadsheetGrid as FullGrid,
  type GridColumn,
  type GridColumnGroup,
  type GridContextMenuEntry,
  type GridContextMenuParams,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid-solid'
import { DAYS, KINDS, createShifts, type Shift } from './data'
import { log, opts, probe } from './opts'

const kindOptions = KINDS.map((k) => ({ value: k, label: k }))
const DOW = ['火', '水', '木', '金', '土', '日', '月']

const makeColumns = (span: string): GridColumn<Shift>[] => [
  { key: 'name', title: '名前', width: 92, pinned: 'left', editable: false, filterType: 'text' },
  { key: 'team', title: '担当', width: 76, editable: false, filterType: 'set', spanRows: span === 'both' || span === 'cell' },
  { key: 'note', title: '固定の時間', width: 110, editor: { type: 'text' }, cellNote: ({ row }) => (row.id === 1 ? '新人研修あり' : undefined) },
  ...DAYS.map(
    (d): GridColumn<Shift> => ({
      key: `d${d}`,
      title: `${d}(${DOW[(d - 1) % 7]})`,
      width: 64,
      align: 'center',
      // 平日は選ぶ・土日は時刻の範囲を打つ
      editor: d % 7 === 5 || d % 7 === 6 ? { type: 'text' } : { type: 'select', options: kindOptions },
      conditionalFormat: { chips: { 早番: 'good', 遅番: 'warning', 休み: 'neutral' } },
    }),
  ),
]

const weekGroups: GridColumnGroup[] = [0, 1, 2, 3, 4].map((w) => ({
  key: `w${w}`,
  title: `第${w + 1}週`,
  collapsible: { keep: [`d${w * 7 + 1}`] },
  children: DAYS.filter((d) => Math.floor((d - 1) / 7) === w).map((d) => `d${d}`),
}))

export function ShiftSheet(props: { Grid: typeof FullGrid; touch: boolean; rtl: boolean; theme: 'auto' | 'light' | 'dark' }) {
  const [rows, setRows] = createSignal<Shift[]>(createShifts(opts.staff))
  const [saved, setSaved] = createSignal('')
  const [query, setQuery] = createSignal('')
  const [confirming, setConfirming] = createSignal(false)
  const [clicks, setClicks] = createSignal(0)
  const columns = makeColumns(opts.span)
  let grid!: SpreadsheetGridHandle<Shift>

  const visible = createMemo(() => (query() === '' ? rows() : rows().filter((r) => r.name.includes(query()))))
  const commit = (next: Shift[]) => {
    log('rows', next.length)
    if (query() === '') setRows(next)
    else {
      const byId = new Map(next.map((r) => [r.id, r]))
      setRows((cur) => cur.map((r) => byId.get(r.id) ?? r))
    }
  }

  const menu = (params: GridContextMenuParams<Shift>): GridContextMenuEntry[] => {
    const target = params.target
    log('menu', target.type, target.rowKey, target.type === 'cell' ? target.column.key : null)
    if (target.type !== 'cell') return params.defaultItems
    const fill = (value: string) => () => {
      if (params.selection?.type !== 'cell') return
      const sel = params.selection.range
      const edits: { rowKey: number; columnKey: string; value: string }[] = []
      const top = Math.min(sel.start.row, sel.end.row)
      const bottom = Math.max(sel.start.row, sel.end.row)
      const left = Math.min(sel.start.col, sel.end.col)
      const right = Math.max(sel.start.col, sel.end.col)
      for (let r = top; r <= bottom; r++) {
        const key = grid.getRowKey(r)
        if (key === undefined || key === null) continue
        for (let c = left; c <= right; c++) {
          const col = columns.find((x) => grid.getColIndex(x.key) === c)
          if (col && col.key.startsWith('d')) edits.push({ rowKey: key as number, columnKey: col.key, value })
        }
      }
      grid.setCellValues(edits)
      log('fill', value, edits.length)
    }
    return [
      ...params.defaultItems,
      'separator',
      { kind: 'label', label: '勤務をまとめて入れる' },
      { id: 'rest', label: 'ぜんぶ休みにする', onSelect: fill('休み') },
      { id: 'early', label: 'ぜんぶ早番にする', onSelect: fill('早番') },
      { id: 'dialog', label: '保存の確認を開く', onSelect: () => setConfirming(true) },
    ]
  }

  probe.shift = {
    rows: () => rows(),
    grid: () => grid,
    setRows: (fn: (r: Shift[]) => Shift[]) => setRows(fn),
    reset: () => setRows(createShifts(opts.staff)),
  }

  return (
    <section class="page">
      <div class="toolbar">
        <input
          class="search"
          type="search"
          placeholder="名前で探す"
          value={query()}
          onInput={(e) => setQuery(e.currentTarget.value)}
        />
        <button type="button" onClick={() => setConfirming(true)}>
          保存
        </button>
        <button type="button" onClick={() => setRows((cur) => cur.slice(0, Math.max(0, cur.length - 25)))}>
          人を減らす
        </button>
        <span class="status">
          {saved()} 押した {clicks()}
        </span>
      </div>
      <div class="grid-area" dir={props.rtl ? 'rtl' : 'ltr'}>
        <props.Grid<Shift>
          ref={(h) => (grid = h)}
          rows={visible()}
          columns={columns}
          columnGroups={opts.span === 'both' || opts.span === 'group' ? weekGroups : undefined}
          onRowsChange={commit}
          rowKeyGetter={(row) => row.id}
          height="100%"
          theme={props.theme}
          touch={props.touch}
          fillHandle
          multiRangeSelection
          pagination={{ pageSize: 20, pageSizeOptions: [20, 40] }}
          enableContextMenu={opts.menu === 'none' ? false : 'standard'}
          getContextMenuItems={opts.menu === 'none' ? undefined : menu}
          readOnly={opts.ro}
          createRow={() => ({ ...createShifts(1)[0]!, id: Math.floor(Math.random() * 1e9), name: '新しい人' })}
          onCellClick={(p) => {
            setClicks((n) => n + 1)
            log('click', p.rowKey, p.columnKey)
          }}
          onPasteSkipped={(p) => log('skipped', JSON.stringify(p).slice(0, 200))}
        />
      </div>
      <Show when={confirming()}>
        <div class="dialog-back" onClick={() => setConfirming(false)}>
          <div class="dialog" role="dialog" aria-modal="true" aria-label="保存の確認" onClick={(e) => e.stopPropagation()}>
            <p>{rows().length} 人の勤務を保存しますか?</p>
            <button
              type="button"
              onClick={() => {
                setSaved(`保存 ${new Date().toLocaleTimeString('ja-JP')}`)
                setConfirming(false)
              }}
            >
              保存する
            </button>
            <button type="button" onClick={() => setConfirming(false)}>
              やめる
            </button>
          </div>
        </div>
      </Show>
    </section>
  )
}
