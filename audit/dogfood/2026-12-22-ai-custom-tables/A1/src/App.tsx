import { useCallback, useMemo, useRef, useState } from 'react'
import { SpreadsheetGrid, type GridColumn, type GridFilterContext, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid'
import { GridAskBar, useGridAgentTools, type GridAgentAction, type GridAgentConfirmRequest, type GridAsk, type GridAskRequest } from '@ishibashi0112/spreadsheet-grid/ai'
import { findAiGaps } from '@ishibashi0112/spreadsheet-grid/testing'
import { z } from 'zod'
import { STATUS, makeExpenses, type Expense } from './data'

if (new URLSearchParams(location.search).has('dark')) document.documentElement.classList.add('dark')
const noAi = new URLSearchParams(location.search).has('noai')

const amountRange = z.object({
  min: z.number().min(0).nullable().describe('下限(円)'),
  max: z.number().min(0).nullable().describe('上限(円)'),
})
type AmountRange = z.infer<typeof amountRange>
const yen = (n: number) => `${n.toLocaleString('ja-JP')} 円`

function AmountFilter({ ctx }: { ctx: GridFilterContext }) {
  const value = (ctx.value ?? { min: null, max: null }) as AmountRange
  const presets: AmountRange[] = [{ min: null, max: 10000 }, { min: 10000, max: 50000 }, { min: 50000, max: null }]
  return (
    <div className="flex w-52 flex-col gap-1">
      {presets.map((p) => (
        <button key={`${p.min}`} type="button" aria-pressed={value.min === p.min && value.max === p.max} onClick={() => ctx.apply(p)} className="rounded border border-slate-300 px-2 py-1 text-left aria-pressed:border-blue-600">
          {p.min === null ? '' : yen(p.min)}〜{p.max === null ? '' : yen(p.max)}
        </button>
      ))}
    </div>
  )
}

const COLORS: Record<Expense['status'], string> = { draft: 'bg-slate-500', waiting: 'bg-amber-700', approved: 'bg-green-700', rejected: 'bg-red-700' }

type Pending = { request: GridAgentConfirmRequest; resolve: (ok: boolean) => void }

export function App() {
  const gridRef = useRef<SpreadsheetGridHandle<Expense>>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const [rows, setRows] = useState(() => makeExpenses(60))
  const [pending, setPending] = useState<Pending | null>(null)

  // 画面のボタンと AI の操作で同じ処理。
  const approve = useCallback((ids: string[]) => setRows((now) => now.map((r) => (ids.includes(r.id) ? { ...r, status: 'approved' as const } : r))), [])
  const reject = useCallback((ids: string[], reason: string) => setRows((now) => now.map((r) => (ids.includes(r.id) ? { ...r, status: 'rejected' as const, comment: reason } : r))), [])

  const columns = useMemo<GridColumn<Expense>[]>(() => {
    const list: GridColumn<Expense>[] = [
      { key: 'id', title: '番号', width: 90, editable: false },
      { key: 'title', title: '件名', width: 110 },
      {
        key: 'amount', title: '金額', width: 110, align: 'right', editor: { type: 'number' }, valueFormatter: ({ value }) => yen(Number(value)),
        filterType: 'custom', renderFilter: (ctx) => <AmountFilter ctx={ctx} />,
        filterValueFormatter: (v) => { const r = v as AmountRange; return `${r.min ?? ''}〜${r.max ?? ''} 円` },
        filterFn: (row, f) => { const r = (f as { value: AmountRange }).value; return (r.min === null || row.amount >= r.min) && (r.max === null || row.amount <= r.max) },
        ai: { hint: '円', filter: { description: '金額の範囲。片側だけなら、もう片方は null', schema: amountRange } },
      },
      {
        key: 'status', title: '状態', width: 100, editable: false,
        renderCell: ({ row }) => <span className={`rounded-full px-2 text-xs text-white ${COLORS[row.status]}`}>{STATUS[row.status]}</span>,
        ai: { read: (row) => STATUS[row.status] },
      },
      {
        key: 'applicant', title: '申請者', width: 130, renderCell: ({ row }) => <>{row.applicant.name}<small className="ml-1 opacity-70">{row.applicant.dept}</small></>,
        ai: { read: (row) => `${row.applicant.name} ${row.applicant.dept}` },
      },
      {
        key: 'tags', title: 'タグ', width: 120, renderCell: ({ row }) => row.tags.map((t) => <span key={t} className="mr-1 rounded border px-1 text-xs">{t}</span>),
        ai: { read: (row) => row.tags },
      },
      {
        key: 'actions', title: '操作', width: 170, getValue: () => '', editable: false,
        renderCell: ({ row }) => row.status === 'waiting' && (
          <span className="flex gap-1 text-xs">
            <button type="button" className="rounded border px-2" onClick={() => approve([row.id])}>承認する</button>
            <button type="button" className="rounded border px-2" onClick={() => reject([row.id], '画面から')}>差し戻す</button>
          </span>
        ),
      },
    ]
    return noAi ? list.map(({ ai: _ai, ...column }) => column) : list
  }, [approve, reject])

  const actions = useMemo<GridAgentAction<Expense>[]>(() => {
    const waiting = (row: Expense) => row.status === 'waiting' || '承認待ちの経費だけです'
    return [
      { name: 'approve', title: '承認する', description: '経費を承認する。申請者に通知が届き、取り消せない', available: waiting, run: ({ rows: t }) => approve(t.map((r) => r.id)) },
      {
        name: 'reject', title: '差し戻す', description: '経費を理由つきで申請者へ差し戻す', available: waiting,
        input: z.object({ reason: z.string().min(1).describe('申請者に伝える理由') }),
        run: ({ rows: t, input }) => reject(t.map((r) => r.id), (input as { reason: string }).reason),
      },
      { name: 'total', title: '合計を出す', description: '選んだ経費の金額の合計を返す', readOnly: true, run: ({ rows: t }) => ({ total: t.reduce((sum, r) => sum + r.amount, 0) }) },
    ]
  }, [approve, reject])

  const tools = useGridAgentTools<Expense>({
    grid: gridRef, columns, name: 'expenses', description: '経費の申請', readRows: true, readSelection: true, editCells: true, actions: noAi ? undefined : actions,
    confirm: (request) => new Promise<boolean>((resolve) => {
      setPending({ request, resolve })
      request.signal?.addEventListener('abort', () => { setPending(null); resolve(false) })
    }),
  })
  const answer = (ok: boolean) => { pending?.resolve(ok); setPending(null) }

  // ことばの絞り込み: 見本の答え(AI は呼ばない)。
  const ask = useCallback<GridAsk>(async (request: GridAskRequest) => {
    Object.assign(window, { __askRequest: request })
    return { mode: 'replace', filters: [], sort: [{ column: 'amount', direction: 'desc' }], search: null, hide: [], show: [], customFilters: [{ column: 'amount', value: '{"min":50000,"max":null}' }], unsupported: null }
  }, [])

  Object.assign(window, { __tools: tools, __rows: rows, __gaps: () => findAiGaps(boxRef.current!, tools) })
  return (
    <main className="mx-auto max-w-5xl p-6">
      <h1 className="mb-3 text-lg font-bold">経費の承認</h1>
      <GridAskBar grid={gridRef} columns={columns} ask={ask} />
      <div ref={boxRef} className="mt-2">
        <SpreadsheetGrid ref={gridRef} rows={rows} columns={columns} onRowsChange={setRows} rowKeyGetter={(r) => r.id} height={420} theme="class" enableColumnFilter />
      </div>
      {pending && (
        <div role="dialog" aria-modal="true" aria-label="AI からの操作の確認" className="fixed inset-0 z-50 grid place-items-center bg-black/40">
          <div className="w-96 rounded-lg bg-white p-4 text-slate-900 shadow-xl">
            <p data-summary>{pending.request.summary}</p>
            {pending.request.action?.input !== undefined && <p data-input>{JSON.stringify(pending.request.action.input)}</p>}
            <ul data-rows className="my-2 max-h-40 overflow-auto text-sm">
              {(pending.request.rows ?? []).map((r, i) => <li key={i}>{Object.values(r).join(' / ')}</li>)}
            </ul>
            <button type="button" className="rounded bg-blue-700 px-3 py-1 text-white" onClick={() => answer(true)}>行う</button>
            <button type="button" className="ml-2 rounded border px-3 py-1" onClick={() => answer(false)}>やめる</button>
          </div>
        </div>
      )}
    </main>
  )
}