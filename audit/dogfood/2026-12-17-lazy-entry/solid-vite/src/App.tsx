// /lazy の点検用の在庫表(1 万行)。最初は素の表で、画面のチェックボックス(signal)で後から機能を足す。
//   import は全部入りと同じ書き方で、入口だけ `/lazy` にしている。
import { createEffect, createMemo, createSignal, For, onSettled, Show } from 'solid-js'
import {
  SpreadsheetGrid,
  numberFormatter,
  preloadGridFeatures,
  type GridColumn,
  type GridColumnGroup,
  type GridRangeDecoration,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid-solid/lazy'
import '@ishibashi0112/spreadsheet-grid-solid/style.css'
import { CATEGORIES, STATUSES, createItem, createItems, type Item } from './data'
import { log } from './log'

const toOptions = (values: readonly string[]) => values.map((value) => ({ value, label: value }))

// 足せる機能(画面のチェックボックス)。名前は props の名前。
export const FEATURE_KEYS = [
  'find',
  'pagination',
  'columnGroups',
  'totalRow',
  'fillHandle',
  'contextMenuStandard',
  'trackChanges',
  'treeData',
  'headerFilters',
  'spanRows',
  'conditionalFormat',
  'pinnedTopRows',
  'newRow',
  'rangeDecorations',
  'rowEdit',
] as const
export type FeatureKey = (typeof FEATURE_KEYS)[number]

const columnGroups: GridColumnGroup[] = [
  { key: 'goods', title: '商品', children: ['name', 'category'] },
  { key: 'stock', title: '在庫と単価', children: ['qty', 'price'], collapsible: true },
]

const pinnedTop: Item[] = [
  { id: -1, code: '目標', name: '(目標)', category: '', qty: 300, price: 1000, arrivedAt: '', status: '販売中' },
]

// ?native=1 で日付の列を picker: 'native' にする(後から読む機能を使わない表にする)
const NATIVE_DATE = new URLSearchParams(location.search).has('native')

// 木: 10 行ごとの先頭の行を親にする(id 1 の下に 2〜10、11 の下に 12〜20 …)
const parentOf = (row: Item) => (row.id % 10 === 1 ? null : row.id - ((row.id - 1) % 10))

export function InventoryTable() {
  const [rows, setRows] = createSignal(createItems(10_000))
  const [on, setOn] = createSignal<Record<FeatureKey, boolean>>(
    Object.fromEntries(FEATURE_KEYS.map((k) => [k, false])) as Record<FeatureKey, boolean>,
  )
  const [mounted, setMounted] = createSignal(true)
  // ?loading=1 で loading を立てる(機能の読み込み中と同じかを比べる)
  const [loadingFlag, setLoadingFlag] = createSignal(new URLSearchParams(location.search).has('loading'))
  const [changes, setChanges] = createSignal({ rowCount: 0, cellCount: 0 })
  const f = (key: FeatureKey) => on()[key]
  const setFeature = (key: FeatureKey, value: boolean) => setOn((prev) => ({ ...prev, [key]: value }))

  let grid: SpreadsheetGridHandle<Item> | undefined

  const columns = createMemo<GridColumn<Item>[]>(() => [
    { key: 'code', title: '品番', width: 100, pinned: 'left', filterType: 'text' },
    { key: 'name', title: '品名', width: 180, minWidth: 180, editable: true, filterType: 'text' },
    {
      key: 'category',
      title: 'カテゴリ',
      width: 110,
      editable: true,
      editor: { type: 'select', options: toOptions(CATEGORIES) },
      filterType: 'set',
      spanRows: f('spanRows') ? true : undefined,
    },
    {
      key: 'qty',
      title: '在庫数',
      width: 120,
      align: 'right',
      editable: true,
      editor: { type: 'number', min: 0, step: 1 },
      valueFormatter: numberFormatter(),
      filterType: 'number',
      aggFunc: 'sum',
      conditionalFormat: f('conditionalFormat') ? { dataBar: {} } : undefined,
    },
    {
      key: 'price',
      title: '単価',
      width: 110,
      align: 'right',
      editable: true,
      editor: { type: 'number', min: 0 },
      valueFormatter: numberFormatter({ maximumFractionDigits: 0 }),
      filterType: 'number',
      aggFunc: 'avg',
    },
    { key: 'arrivedAt', title: '入荷日', width: 130, editable: true, editor: NATIVE_DATE ? { type: 'date', picker: 'native' } : { type: 'date' }, filterType: 'dateSet' },
    {
      key: 'status',
      title: '状態',
      width: 120,
      editable: true,
      editor: { type: 'select', options: toOptions(STATUSES) },
      filterType: 'set',
    },
  ])

  const decorations = createMemo<GridRangeDecoration[] | undefined>(() =>
    f('rangeDecorations')
      ? [{ id: 'd1', rowKeys: [3, 4, 5], columnKeys: ['name', 'category'], label: '確認中', color: '#d9480f' }]
      : undefined,
  )

  // ノート(Solid で気をつけること)の書き方: 「ハンドルは最初の createEffect と onSettled より前に入るので、
  // そこで呼べます(保存した状態を戻す、末尾へスクロールする など)」。?restore=1 で試す。
  if (new URLSearchParams(location.search).has('restore')) {
    onSettled(() => {
      grid!.applyState({ sort: [{ columnKey: 'qty', direction: 'desc' }] })
      grid!.scrollToBottom()
      log('restore:done')
    })
  }
  // ノートの「ハンドルは最初の createEffect と onSettled より前に入る」を確かめる
  onSettled(() => log('onSettled', { grid: grid ? 'handle' : 'undefined' }))
  createEffect(
    () => rows().length,
    (n) => log('effect:rows', { n, grid: grid ? 'handle' : 'undefined' }),
  )

  // 開発・点検用に外から操作できるようにする(Playwright から使う)
  ;(window as any).__app = {
    setFeature,
    setMounted,
    setLoadingFlag,
    getRows: () => rows(),
    setRows,
    grid: () => grid,
  }

  return (
    <div class="app">
      <header class="toolbar">
        <h1>在庫一覧(/lazy)</h1>
        <button type="button" onClick={() => setRows((cur) => [createItem(Math.max(0, ...cur.map((r) => r.id)) + 1), ...cur])}>
          先頭に行を追加
        </button>
        <button type="button" id="btn-print" onClick={() => grid?.print().then((r) => log('print', r))}>
          印刷
        </button>
        <button type="button" id="btn-preload" onClick={() => preloadGridFeatures(['find', 'pagination']).then(() => log('preloaded'))}>
          検索とページ送りを先に読む
        </button>
        <button type="button" id="btn-toggle-mount" onClick={() => setMounted((m) => !m)}>
          表を外す / 付け直す
        </button>
        <span id="changes">未保存 {changes().rowCount} 行 / {changes().cellCount} セル</span>
      </header>
      <fieldset class="features">
        <legend>機能を足す</legend>
        <For each={FEATURE_KEYS}>
          {(key) => (
            <label>
              <input
                type="checkbox"
                data-feature={key}
                checked={f(key)}
                onChange={(e) => setFeature(key, e.currentTarget.checked)}
              />
              {key}
            </label>
          )}
        </For>
      </fieldset>
      <div class="grid-area">
        <Show when={mounted()}>
          <SpreadsheetGrid
            ref={(handle) => {
              log('ref', { handle: handle ? 'handle' : String(handle), skeleton: !!document.querySelector('.ssg-root') })
              grid = handle
              ;(window as any).__grid = handle
            }}
            rows={rows()}
            columns={columns()}
            onRowsChange={(next) => setRows(next)}
            rowKeyGetter={(row) => row.id}
            height="100%"
            theme="light"
            onActiveCellChange={(p) => log('activeCell', p ? { row: p.rowKey, col: p.columnKey } : null)}
            find={f('find')}
            pagination={f('pagination')}
            columnGroups={f('columnGroups') ? columnGroups : undefined}
            totalRow={f('totalRow')}
            fillHandle={f('fillHandle')}
            enableContextMenu={f('contextMenuStandard') ? 'standard' : false}
            trackChanges={f('trackChanges')}
            onChangesChange={f('trackChanges') ? (s) => setChanges(s) : undefined}
            treeData={f('treeData') ? { getParentKey: parentOf, column: 'name' } : undefined}
            headerFilters={f('headerFilters')}
            pinnedTopRows={f('pinnedTopRows') ? pinnedTop : undefined}
            newRow={f('newRow')}
            createRow={() => createItem(Math.max(0, ...rows().map((r) => r.id)) + 1)}
            rangeDecorations={decorations()}
            editMode={f('rowEdit') ? 'row' : 'cell'}
            loading={loadingFlag()}
          />
        </Show>
      </div>
    </div>
  )
}