// 擬似のサーバー(ブラウザの中)。遅延 300〜800ms、10 回に 1 回失敗。
import type { ColumnFilterValue, ServerSideQuery } from '@ishibashi0112/spreadsheet-grid'
import { generateCustomers, type Customer } from './data'

export const TOTAL_CUSTOMERS = 100_000
const customers: Customer[] = generateCustomers(TOTAL_CUSTOMERS, 20261212)

const settings = { failRate: 0.1, minDelay: 300, maxDelay: 800, failNextSaves: 0, failNextReads: 0 }
export const serverLog: { reads: unknown[]; saves: unknown[] } = { reads: [], saves: [] }

const randomDelay = () => settings.minDelay + Math.random() * (settings.maxDelay - settings.minDelay)

const delay = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => { clearTimeout(timer); reject(signal.reason) }, { once: true })
  })

function matchFilter(value: unknown, filter: ColumnFilterValue): boolean {
  switch (filter.kind) {
    case 'text':
    case 'date':
      return String(value ?? '').toLowerCase().includes(String(filter.value).toLowerCase())
    case 'set': {
      const hit = filter.values.includes(String(value ?? ''))
      return filter.mode === 'exclude' ? !hit : hit
    }
    case 'number': {
      const parsed = filter.parsed
      if (parsed === null) return String(value ?? '').includes(filter.raw)
      if (parsed.mode === 'blank' || parsed.mode === 'notBlank') {
        return (value === null || value === undefined || value === '') === (parsed.mode === 'blank')
      }
      const num = Number(value)
      if (parsed.mode === 'range') return num >= parsed.min && num <= parsed.max
      switch (parsed.operator) {
        case '>': return num > parsed.value
        case '>=': return num >= parsed.value
        case '<': return num < parsed.value
        case '<=': return num <= parsed.value
        case '=': return num === parsed.value
        case '!=': return num !== parsed.value
      }
      return true
    }
    default:
      return true
  }
}

const collator = new Intl.Collator('ja')
function applyQuery(query: ServerSideQuery): Customer[] {
  let result = customers
  const globalText = query.globalText?.toLowerCase()
  if (globalText) result = result.filter((c) => Object.values(c).some((v) => String(v).toLowerCase().includes(globalText)))
  for (const [key, filter] of Object.entries(query.columnFilters ?? {})) {
    result = result.filter((c) => matchFilter(c[key as keyof Customer], filter))
  }
  const sort = query.sort ?? []
  if (sort.length > 0) {
    result = [...result].sort((a, b) => {
      for (const { columnKey, direction } of sort) {
        const av = a[columnKey as keyof Customer]
        const bv = b[columnKey as keyof Customer]
        const diff = typeof av === 'number' && typeof bv === 'number' ? av - bv : collator.compare(String(av), String(bv))
        if (diff !== 0) return direction === 'desc' ? -diff : diff
      }
      return 0
    })
  }
  return result
}

let lastQueryKey: string | null = null
let lastResult: Customer[] = []

export async function fetchCustomers(params: { startIndex: number; endIndex: number; query: ServerSideQuery; signal: AbortSignal }) {
  await delay(randomDelay(), params.signal)
  const fail = settings.failNextReads > 0 ? (settings.failNextReads--, true) : Math.random() < settings.failRate
  serverLog.reads.push({ start: params.startIndex, end: params.endIndex, query: params.query, fail, at: Date.now() })
  if (fail) throw new Error('顧客一覧の取得に失敗しました(擬似のサーバー)')
  const queryKey = JSON.stringify(params.query)
  if (queryKey !== lastQueryKey) { lastResult = applyQuery(params.query); lastQueryKey = queryKey }
  // 取得した時点の写しを返す(サーバーから届く JSON と同じく別のオブジェクト)
  return { rows: lastResult.slice(params.startIndex, params.endIndex).map((c) => ({ ...c })), totalRowCount: lastResult.length }
}

export async function saveCustomers(rows: Customer[]): Promise<void> {
  await delay(randomDelay())
  const fail = settings.failNextSaves > 0 ? (settings.failNextSaves--, true) : Math.random() < settings.failRate
  serverLog.saves.push({ ids: rows.map((r) => r.id), fail, at: Date.now() })
  if (fail) throw new Error('保存に失敗しました(擬似のサーバー)')
  for (const row of rows) customers[row.id - 1] = { ...row }
  lastQueryKey = null
}

export const serverControl = {
  setFailRate: (rate: number) => { settings.failRate = rate },
  setDelay: (min: number, max: number) => { settings.minDelay = min; settings.maxDelay = max },
  failNextSaves: (n: number) => { settings.failNextSaves = n },
  failNextReads: (n: number) => { settings.failNextReads = n },
  getCustomer: (id: number) => ({ ...customers[id - 1] }),
  settings,
}
