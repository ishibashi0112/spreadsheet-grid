// 非同期に届く行の表。最初から後から読む機能(find / pagination / totalRow / fillHandle)を使う。
import { createSignal, isPending, Loading } from 'solid-js'
import {
  SpreadsheetGrid,
  numberFormatter,
  type GridColumn,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid-solid/lazy'
import '@ishibashi0112/spreadsheet-grid-solid/style.css'
import { createItems, type Item } from './data'
import { log } from './log'

const columns: GridColumn<Item>[] = [
  { key: 'code', title: '品番', width: 100, pinned: 'left' },
  { key: 'name', title: '品名', width: 180, editable: true, filterType: 'text' },
  { key: 'qty', title: '在庫数', width: 120, align: 'right', editable: true, editor: { type: 'number' }, valueFormatter: numberFormatter(), aggFunc: 'sum' },
  { key: 'status', title: '状態', width: 120 },
]

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export function AsyncTable() {
  const [version, setVersion] = createSignal(0)
  const [rows, setRows] = createSignal<Item[]>(async () => {
    const v = version()
    log('fetch:start', v)
    await wait(1500)
    log('fetch:end', v)
    return createItems(3000).map((r) => (v === 0 ? r : { ...r, name: `${r.name} v${v}` }))
  })
  let grid: SpreadsheetGridHandle<Item> | undefined
  ;(window as any).__async = { refetch: () => setVersion((v) => v + 1), grid: () => grid }

  return (
    <div class="app">
      <header class="toolbar">
        <h1>非同期の行(/lazy、最初から find / pagination / totalRow / fillHandle)</h1>
        <button type="button" id="btn-refetch" onClick={() => setVersion((v) => v + 1)}>
          取り直す
        </button>
      </header>
      <div class="grid-area">
        <Loading fallback={<p id="async-fallback">行を読み込み中…</p>}>
          <span id="pending">{isPending(() => rows()) ? '取り直し中…' : ''}</span>
          <SpreadsheetGrid
            ref={(handle) => {
              log('ref', { handle: handle ? 'handle' : String(handle), root: !!document.querySelector('.ssg-root') })
              grid = handle
            }}
            rows={rows()}
            columns={columns}
            onRowsChange={(next) => setRows(next)}
            rowKeyGetter={(row) => row.id}
            height="100%"
            theme="light"
            find
            pagination
            totalRow
            fillHandle
          />
        </Loading>
      </div>
    </div>
  )
}