import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  SpreadsheetGrid,
  numberFormatter,
  type GridColumn,
  type GridColumnGroup,
  type GridSelection,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid'
import { ACCOUNTS, DEPTS, STATUSES, type Txn } from './data'
import { fetchTransactions, saveTransactions } from './fakeServer'

// 切り替え(URL の ?f=... でも選べる)
const FLAGS = [
  ['pagination', 'ページ送り'],
  ['group', '行グループ(部門)'],
  ['tree', 'ツリー(部門 → 科目 → 明細)'],
  ['newRow', '入力行'],
  ['span', 'セルの結合(日付・部門)'],
  ['headerFilters', '見出しのフィルター欄'],
  ['colGroups', '列のグループ'],
  ['pinnedRows', '固定行'],
  ['total', '合計行'],
  ['pinnedCols', '固定列'],
  ['readOnly', '読み取り専用'],
  ['loading', '読み込み中'],
  ['label', 'ラベル行(月)'],
  ['dark', 'ダーク'],
  ['excel', 'Excel のキー'],
  ['fill', 'フィルハンドル'],
  ['menu', '右クリックの標準の項目'],
  ['find', '検索と置換'],
] as const
type Flag = (typeof FLAGS)[number][0]

const params = new URLSearchParams(location.search)
const initialFlags = new Set((params.get('f') ?? '').split(',').filter(Boolean) as Flag[])
const ROW_COUNT = Number(params.get('n') ?? 200000)
const MULTI = params.get('multi') !== '0'

const rowKeyGetter = (row: Txn) => row.id

const yen = numberFormatter({ maximumFractionDigits: 0 })

function describe(sel: NonNullable<GridSelection>) {
  if (sel.type === 'row') return `行 ${sel.startRow}〜${sel.endRow}`
  if (sel.type === 'col') return `列 ${sel.startCol}〜${sel.endCol}`
  const { start, end } = sel.range
  return `セル (${start.row},${start.col})〜(${end.row},${end.col})`
}

declare global {
  interface Window {
    __grid: SpreadsheetGridHandle<Txn> | null
    __rows: () => Txn[]
    __changes: { prev: Txn[]; next: Txn[] }[]
    __diff: (i?: number) => { id: string; key: string; before: unknown; after: unknown }[]
    __stateLog: unknown[]
  }
}

export function App() {
  const [flags, setFlags] = useState<Set<Flag>>(initialFlags)
  const on = (f: Flag) => flags.has(f)
  const kind: 'flat' | 'tree' | 'label' = on('tree') ? 'tree' : on('label') ? 'label' : 'flat'

  const [rows, setRows] = useState<Txn[]>([])
  const [fetching, setFetching] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [dirty, setDirty] = useState<Map<string, Txn>>(new Map())
  const gridRef = useRef<SpreadsheetGridHandle<Txn>>(null)
  const rowsHolder = useRef<Txn[]>([])

  const load = useCallback(async () => {
    setFetching(true)
    setError(null)
    try {
      const data = await fetchTransactions(kind, ROW_COUNT)
      setRows(data)
      setDirty(new Map())
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setFetching(false)
    }
  }, [kind])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    rowsHolder.current = rows
  }, [rows])

  useEffect(() => {
    window.__grid = gridRef.current
    window.__rows = () => rowsHolder.current
    window.__changes ??= []
    window.__stateLog ??= []
    window.__diff = (i = window.__changes.length - 1) => {
      const c = window.__changes[i]
      if (!c) return []
      const byId = new Map(c.prev.map((r) => [r.id, r]))
      const out: { id: string; key: string; before: unknown; after: unknown }[] = []
      for (const n of c.next) {
        const p = byId.get(n.id)
        if (!p) {
          out.push({ id: n.id, key: '(追加)', before: null, after: n })
          continue
        }
        if (p === n) continue
        for (const k of Object.keys({ ...p, ...n }) as (keyof Txn)[]) {
          if (p[k] !== n[k]) out.push({ id: n.id, key: k, before: p[k], after: n[k] })
        }
      }
      const nextIds = new Set(c.next.map((r) => r.id))
      for (const p of c.prev) if (!nextIds.has(p.id)) out.push({ id: p.id, key: '(削除)', before: p, after: null })
      return out
    }
  })

  const onRowsChange = useCallback((next: Txn[]) => {
    setRows((prev) => {
      window.__changes.push({ prev, next })
      if (window.__changes.length > 10) window.__changes.shift()
      // 変わった行を保存待ちに入れる
      const prevById = new Map(prev.map((r) => [r.id, r]))
      setDirty((d) => {
        const m = new Map(d)
        for (const r of next) if (prevById.get(r.id) !== r) m.set(r.id, r)
        return m
      })
      return next
    })
  }, [])

  const save = async () => {
    const changed = [...dirty.values()]
    if (changed.length === 0) return
    setMessage('保存中…')
    try {
      const res = await saveTransactions(changed)
      setDirty(new Map())
      setMessage(`${res.saved} 件を保存しました`)
    } catch (e) {
      setMessage((e as Error).message)
    }
  }

  const statusOptions = useMemo(() => STATUSES.map((s) => ({ value: s, label: s })), [])
  const columns = useMemo<GridColumn<Txn>[]>(
    () => [
      { key: 'id', title: '伝票番号', width: 110, editable: false, pinned: on('pinnedCols') ? 'left' : undefined },
      {
        key: 'date', title: '日付', width: 120, editor: { type: 'date' }, filterType: 'date',
        spanRows: on('span') ? true : undefined,
      },
      {
        key: 'dept', title: '部門', width: 110, filterType: 'set', editor: { type: 'select', options: DEPTS.map((d) => ({ value: d, label: d })) },
        rowGroup: on('group') ? true : undefined,
        spanRows: on('span') ? true : undefined,
      },
      { key: 'account', title: '勘定科目', width: 130, filterType: 'set', editor: { type: 'select', options: ACCOUNTS.map((d) => ({ value: d, label: d })) } },
      { key: 'memo', title: '摘要', width: 200, filterType: 'text' },
      {
        key: 'amount', title: '金額', width: 120, filterType: 'number', editor: { type: 'number', min: 0 },
        valueFormatter: yen, aggFunc: 'sum', align: 'right',
      },
      { key: 'owner', title: '担当', width: 120, filterType: 'text' },
      { key: 'status', title: '状態', width: 100, filterType: 'select', editor: { type: 'select', options: statusOptions }, pinned: on('pinnedCols') ? 'right' : undefined },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [flags, statusOptions],
  )

  const columnGroups = useMemo<GridColumnGroup[]>(
    () => [
      { key: 'voucher', title: '伝票', children: ['id', 'date'] },
      { key: 'class', title: '分類', children: ['dept', 'account'] },
      { key: 'content', title: '内容', children: ['memo', 'amount'] },
      { key: 'proc', title: '処理', children: ['owner', 'status'] },
    ],
    [],
  )

  const pinnedTop = useMemo<Txn[]>(
    () => [{ id: 'P-budget', date: '', dept: '', account: '', memo: '予算(月)', amount: 120000000, owner: '', status: '' }],
    [],
  )
  const pinnedBottom = useMemo<Txn[]>(
    () => [{ id: 'P-last', date: '', dept: '', account: '', memo: '前年同月', amount: 98000000, owner: '', status: '' }],
    [],
  )

  const [rangesText, setRangesText] = useState('')
  const readRanges = () => {
    const g = gridRef.current
    if (!g) return
    const ranges = g.getSelectionRanges()
    const lines = ranges.map((r, i) => {
      const data = g.getExportData({ scope: 'selection', rangeIndex: i })
      return `${i + 1}. ${describe(r)} → ${data.rows.length} 行 × ${data.columns.length} 列`
    })
    setRangesText(lines.join('\n') || '(選択なし)')
  }

  const toggle = (f: Flag) => {
    setFlags((prev) => {
      const next = new Set(prev)
      if (next.has(f)) next.delete(f)
      else next.add(f)
      const url = new URL(location.href)
      url.searchParams.set('f', [...next].join(','))
      history.replaceState(null, '', url)
      return next
    })
  }

  return (
    <div className={`flex h-screen flex-col gap-2 p-3 ${on('dark') ? 'dark bg-slate-900 text-slate-100' : ''}`}>
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="text-lg font-bold">取引明細</h1>
        <span className="text-sm text-slate-500">{rows.length.toLocaleString()} 行</span>
        <button className="rounded bg-blue-600 px-3 py-1 text-sm text-white disabled:opacity-40" disabled={dirty.size === 0} onClick={save}>
          保存({dirty.size})
        </button>
        <button className="rounded border px-3 py-1 text-sm" onClick={readRanges} data-testid="read-ranges">
          範囲を読む
        </button>
        <button
          className="rounded border px-3 py-1 text-sm"
          onClick={() => {
            gridRef.current?.selectRanges(
              [
                { type: 'col', startCol: 1, endCol: 1 },
                { type: 'col', startCol: 5, endCol: 5 },
              ],
              { scrollIntoView: true },
            )
            gridRef.current?.focus()
          }}
        >
          日付と金額の列を選ぶ
        </button>
        {message && <span className="text-sm" data-testid="message">{message}</span>}
      </header>
      <details className="text-sm" open>
        <summary className="cursor-pointer">表示の切り替え</summary>
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
          {FLAGS.map(([f, label]) => (
            <label key={f} className="flex items-center gap-1">
              <input type="checkbox" checked={on(f)} onChange={() => toggle(f)} data-flag={f} />
              {label}
            </label>
          ))}
        </div>
      </details>
      {error && (
        <div className="rounded border border-red-300 bg-red-50 p-2 text-sm text-red-700" role="alert">
          {error}
          <button className="ml-2 underline" onClick={() => void load()}>
            再試行
          </button>
        </div>
      )}
      {rangesText && <pre className="max-h-24 overflow-auto rounded bg-slate-100 p-2 text-xs text-slate-800" data-testid="ranges">{rangesText}</pre>}
      <div className="min-h-0 flex-1">
        <SpreadsheetGrid
          ref={gridRef}
          rows={rows}
          onRowsChange={onRowsChange}
          columns={columns}
          rowKeyGetter={rowKeyGetter}
          height="100%"
          ariaLabel="取引明細"
          theme={on('dark') ? 'dark' : 'light'}
          multiRangeSelection={MULTI}
          loading={fetching || on('loading')}
          readOnly={on('readOnly')}
          pagination={on('pagination') ? { pageSize: 100 } : undefined}
          treeData={on('tree') ? { getParentKey: (row) => row.parentId ?? null, column: 'memo' } : undefined}
          newRow={on('newRow')}
          createRow={() => ({ id: `N${Date.now()}${Math.floor(Math.random() * 1000)}`, date: '', dept: '', account: '', memo: '', amount: null, owner: '', status: '未承認' })}
          headerFilters={on('headerFilters')}
          columnGroups={on('colGroups') ? columnGroups : undefined}
          pinnedTopRows={on('pinnedRows') ? pinnedTop : undefined}
          pinnedBottomRows={on('pinnedRows') ? pinnedBottom : undefined}
          totalRow={on('total')}
          labelRow={on('label') ? { isLabelRow: (row) => row.kind === 'label', getLabel: (row) => row.label ?? '' } : undefined}
          excelShortcuts={on('excel')}
          fillHandle={on('fill')}
          enableContextMenu={on('menu') ? 'standard' : undefined}
          find={on('find') ? { replace: true } : undefined}
          onStateChange={(s) => {
            window.__stateLog?.push(s)
            if (window.__stateLog && window.__stateLog.length > 50) window.__stateLog.shift()
          }}
        />
      </div>
    </div>
  )
}
