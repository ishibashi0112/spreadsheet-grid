import { createMemo, createSignal, Show } from 'solid-js'
import { SpreadsheetGrid, type GridColumn, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid-solid'
import { makeColumnGroups, makeColumns, makeRows, type Row } from './data'

// ?drag=live で列のドラッグを live 方式に(確かめ用)
const DRAG_MOTION: 'ghost' | 'live' = new URLSearchParams(location.search).get('drag') === 'live' ? 'live' : 'ghost'

type Mode = 'wide' | 'narrow'
type Tab = 'grid' | 'summary'
type FrameWidth = '100%' | '1100px' | '700px'

declare global {
  interface Window {
    __grid?: SpreadsheetGridHandle<Row> | undefined
  }
}

const pressed = (on: boolean) => (on ? 'true' : 'false')

export function App() {
  const [rows, setRows] = createSignal<Row[]>(makeRows(20000))
  const [mode, setMode] = createSignal<Mode>('wide')
  const [columns, setColumns] = createSignal<GridColumn<Row>[]>(makeColumns('wide'))
  const columnGroups = createMemo(() => makeColumnGroups(mode()))
  const [mounted, setMounted] = createSignal(true)
  const [tab, setTab] = createSignal<Tab>('grid')
  const [frameWidth, setFrameWidth] = createSignal<FrameWidth>('100%')

  const switchMode = (next: Mode) => {
    setMode(next)
    setColumns(makeColumns(next))
  }

  return (
    <>
      <div class="toolbar">
        <span class="label">表</span>
        <button data-testid="toggle-mount" aria-pressed={pressed(mounted())} onClick={() => setMounted((v) => !v)}>
          {mounted() ? '表を外す' : '表を付ける'}
        </button>
        <span class="sep" />
        <span class="label">タブ</span>
        <button data-testid="tab-grid" aria-pressed={pressed(tab() === 'grid')} onClick={() => setTab('grid')}>
          一覧
        </button>
        <button data-testid="tab-summary" aria-pressed={pressed(tab() === 'summary')} onClick={() => setTab('summary')}>
          集計
        </button>
        <span class="sep" />
        <span class="label">表の幅</span>
        <button data-testid="width-full" aria-pressed={pressed(frameWidth() === '100%')} onClick={() => setFrameWidth('100%')}>
          全幅
        </button>
        <button data-testid="width-1100" aria-pressed={pressed(frameWidth() === '1100px')} onClick={() => setFrameWidth('1100px')}>
          1100px
        </button>
        <button data-testid="width-700" aria-pressed={pressed(frameWidth() === '700px')} onClick={() => setFrameWidth('700px')}>
          700px
        </button>
        <span class="sep" />
        <span class="label">列</span>
        <button data-testid="cols-wide" aria-pressed={pressed(mode() === 'wide')} onClick={() => switchMode('wide')}>
          150 列
        </button>
        <button data-testid="cols-narrow" aria-pressed={pressed(mode() === 'narrow')} onClick={() => switchMode('narrow')}>
          40 列
        </button>
        <span class="label" data-testid="col-count">
          {columns().length} 列 / {rows().length} 行
        </span>
      </div>
      <div class="content">
        <div class="grid-frame" data-testid="grid-frame" style={{ display: tab() === 'grid' ? 'block' : 'none', width: frameWidth() }}>
          <Show when={mounted()}>
            <SpreadsheetGrid
              ref={(handle) => (window.__grid = handle)}
              rows={rows()}
              columns={columns()}
              columnGroups={columnGroups()}
              onColumnsChange={setColumns}
              onRowsChange={setRows}
              rowKeyGetter={(row) => row.id}
              showFilterChipBar
              columnDragMotion={DRAG_MOTION}
              height="100%"
            />
          </Show>
        </div>
        <Show when={tab() === 'summary'}>
          <div class="other-tab" data-testid="summary-tab">
            集計のタブ(表は隠れています)。{rows().length} 行。
          </div>
        </Show>
      </div>
    </>
  )
}