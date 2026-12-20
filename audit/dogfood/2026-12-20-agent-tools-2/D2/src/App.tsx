// 部品表(BOM)のツリー。AI エージェントの道具(2.2.0 の 12 の道具)を Solid 版で点検する。
//   ?single=1 で行の選択を 1 行だけ(rowSelectionMode: 'single')、?noconfirm=1 で confirm を外す。
import { createSignal, For, onSettled, Show } from 'solid-js'
import {
  SpreadsheetGrid,
  numberFormatter,
  type GridChangesSummary,
  type GridColumn,
  type GridColumnGroup,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid-solid'
import {
  createGridAgentTools,
  registerGridAgentTools,
  type GridAgentConfirmRequest,
  type GridAgentToolCall,
} from '@ishibashi0112/spreadsheet-grid-solid/ai'
import '@ishibashi0112/spreadsheet-grid-solid/style.css'
import { SUPPLIERS, createBom, createChildPart, type Part } from './data'

const params = new URLSearchParams(location.search)
const SINGLE = params.has('single')
const NO_CONFIRM = params.has('noconfirm')
// ?nohidden=1 で社外秘の列も AI に見せる(columnHints の false を外す。比べるため)
const NO_HIDDEN = params.has('nohidden')
// ?nogroupsopt=1 で道具に columnGroups を渡さない(渡さないときの動きを比べるため)
const NO_GROUPS_OPTION = params.has('nogroupsopt')

const columns: GridColumn<Part>[] = [
  { key: 'partNo', title: '品番', width: 130, pinned: 'left', editable: false, filterType: 'text' },
  { key: 'name', title: '品名', width: 260, editable: true, filterType: 'text' },
  {
    key: 'qty',
    title: '員数',
    width: 80,
    align: 'right',
    editable: true,
    editor: { type: 'number', min: 0, integer: true },
    filterType: 'number',
  },
  {
    key: 'unitCost',
    title: '単価',
    width: 110,
    align: 'right',
    editable: true,
    editor: { type: 'number', min: 0 },
    valueFormatter: numberFormatter({ maximumFractionDigits: 0 }),
    filterType: 'number',
  },
  {
    key: 'supplier',
    title: '仕入先',
    width: 130,
    editable: true,
    editor: { type: 'select', options: SUPPLIERS.map((value) => ({ value, label: value })) },
    filterType: 'set',
  },
  {
    key: 'leadTime',
    title: '調達日数',
    width: 100,
    align: 'right',
    editable: true,
    editor: { type: 'number', min: 0, integer: true },
    filterType: 'number',
    aggFunc: 'max',
  },
  {
    key: 'secret',
    title: '仕入れ原価(社外秘)',
    width: 150,
    align: 'right',
    editable: true,
    editor: { type: 'number', min: 0 },
    filterType: 'number',
    aggFunc: 'sum',
  },
]

const GROUPS: GridColumnGroup[] = [
  { key: 'cost', title: 'コスト', children: ['unitCost', 'secret'], collapsible: true },
  { key: 'supply', title: '調達', children: ['supplier', 'leadTime'], collapsible: { keep: ['supplier'] } },
]

type PendingConfirm = { request: GridAgentConfirmRequest; resolve: (ok: boolean) => void }

const log: unknown[] = []
const push = (type: string, value?: unknown) => {
  log.push({ type, value, at: Math.round(performance.now()) })
}

export function BomTable() {
  const [rows, setRows] = createSignal<Part[]>(createBom())
  const [changes, setChanges] = createSignal<GridChangesSummary>({ rowCount: 0, cellCount: 0 })
  const [columnGroups, setColumnGroups] = createSignal<GridColumnGroup[] | undefined>(GROUPS)
  const [pending, setPending] = createSignal<PendingConfirm | null>(null)
  const [calls, setCalls] = createSignal<GridAgentToolCall[]>([])
  const [selectedCount, setSelectedCount] = createSignal(0)

  let grid!: SpreadsheetGridHandle<Part>

  // 人に確かめる画面(ページの中のダイアログ)。AI の側で止めたら閉じる。
  const confirm = (request: GridAgentConfirmRequest) =>
    new Promise<boolean>((resolve) => {
      push('confirm:open', { tool: request.tool, summary: request.summary, edits: request.edits, rowKeys: request.rowKeys })
      const done = (ok: boolean) => {
        setPending(null)
        push('confirm:answer', ok)
        resolve(ok)
      }
      request.signal?.addEventListener('abort', () => done(false))
      setPending({ request, resolve: done })
    })

  const agentTools = createGridAgentTools<Part>({
    grid: () => grid,
    columns,
    name: 'bom',
    description: '製品の部品表(BOM)。親子の木で、員数は親 1 つあたりの数',
    columnHints: NO_HIDDEN ? { unitCost: '円・税抜', leadTime: '日' } : { unitCost: '円・税抜', leadTime: '日', secret: false },
    // 列のグループを signal で持つときは getter で渡す(道具を実行した時点の値を読む)
    get columnGroups() {
      return NO_GROUPS_OPTION ? undefined : columnGroups()
    },
    allowRowSelection: true,
    readRows: true,
    readSelection: true,
    editCells: true,
    confirm: NO_CONFIRM ? undefined : confirm,
    onToolCall: (call) => setCalls((prev) => [call, ...prev].slice(0, 20)),
  })

  // ブラウザのエージェント(WebMCP)へ登録する。ガイドの Solid の例は本体の onCleanup で外すが、
  // Solid 2.0 の手引き(CHEATSHEET.md「For component-level setup-and-teardown, use onSettled with a returned
  // cleanup, not onCleanup directly」)に合わせて onSettled で登録し、返す関数で外す。
  onSettled(() => {
    const controller = new AbortController()
    void registerGridAgentTools(agentTools, { signal: controller.signal }).then((ok) => push('webmcp', ok))
    return () => controller.abort()
  })

  const activeKey = () => {
    const cell = grid?.getActiveCell()
    return cell ? grid.getRowKey(cell.row) : null
  }
  const addChild = (parentKey?: string) => {
    const parent = parentKey ?? (activeKey() as string | null)
    if (!parent) return
    grid.applyRows((prev) => [...prev, createChildPart(parent)])
  }
  const deleteChecked = (keys?: string[]) => {
    const target = new Set(keys ?? (grid.getSelectedRowKeys() as string[]))
    if (target.size === 0) return
    // 子の行も一緒に消す(親だけ消すと子が根になるため)
    const all = rows()
    const drop = new Set(target)
    let grew = true
    while (grew) {
      grew = false
      for (const row of all) {
        if (row.parent !== null && drop.has(row.parent) && !drop.has(row.partNo)) {
          drop.add(row.partNo)
          grew = true
        }
      }
    }
    grid.applyRows((prev) => prev.filter((row) => !drop.has(row.partNo)))
  }

  // 点検用に外から触れるようにする(Playwright から)
  ;(window as any).agentTools = agentTools
  ;(window as any).__app = {
    grid: () => grid,
    rows: () => rows(),
    setRows,
    log,
    setColumnGroups,
    groups: GROUPS,
    addChild,
    deleteChecked,
    pending: () => (pending() ? { summary: pending()!.request.summary, tool: pending()!.request.tool } : null),
  }

  return (
    <div class="app">
      <header class="toolbar">
        <h1>部品表(BOM)</h1>
        <button type="button" id="btn-add" onClick={() => addChild()}>
          選んだ行の下に部品を足す
        </button>
        <button type="button" id="btn-delete" onClick={() => deleteChecked()}>
          チェックした行を消す
        </button>
        <button type="button" id="btn-save" onClick={() => grid.markChangesSaved()}>
          保存
        </button>
        <button type="button" id="btn-undo" onClick={() => grid.undo()}>
          元に戻す
        </button>
        <label>
          <input
            type="checkbox"
            id="chk-groups"
            checked={columnGroups() !== undefined}
            onChange={(e) => setColumnGroups(e.currentTarget.checked ? GROUPS : undefined)}
          />
          列のグループ
        </label>
        <span id="changes">
          未保存 {changes().rowCount} 行 / {changes().cellCount} セル(追加 {changes().addedCount ?? 0} / 削除{' '}
          {changes().removedCount ?? 0})
        </span>
        <span id="selected">チェック {selectedCount()} 行</span>
      </header>
      <div class="grid-area">
        <SpreadsheetGrid
          ref={grid}
          rows={rows()}
          columns={columns}
          columnGroups={columnGroups()}
          onRowsChange={(next) => {
            push('rowsChange', next.length)
            setRows(next)
          }}
          rowKeyGetter={(row) => row.partNo}
          treeData={{ getParentKey: (row) => row.parent, column: 'name', defaultOpenDepth: 1 }}
          onTreeRowOpenChange={(p) => push('treeOpen', p)}
          trackChanges={{ rows: true }}
          onChangesChange={(s) => {
            push('changes', s)
            setChanges(s)
          }}
          enableRowSelection
          rowSelectionMode={SINGLE ? 'single' : 'multiple'}
          onRowSelectionChange={(model) => {
            push('rowSelection', model)
            setSelectedCount(grid.getSelectedRowCount())
          }}
          onActiveCellChange={(p) => push('activeCell', p ? { row: p.rowKey, col: p.columnKey } : null)}
          height="100%"
          theme="light"
        />
      </div>
      <Show when={pending()}>
        {(p) => (
          <div class="confirm" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
            <p id="confirm-title">AI が表を書き換えようとしています</p>
            <p id="confirm-summary">{p().request.summary}</p>
            <div>
              <button type="button" id="confirm-ok" onClick={() => p().resolve(true)}>
                書く
              </button>
              <button type="button" id="confirm-cancel" onClick={() => p().resolve(false)}>
                やめる
              </button>
            </div>
          </div>
        )}
      </Show>
      <ol class="calls">
        <For each={calls()}>{(call) => <li>{`${call.name} → ${call.output.ok ? 'ok' : 'NG'}`}</li>}</For>
      </ol>
    </div>
  )
}