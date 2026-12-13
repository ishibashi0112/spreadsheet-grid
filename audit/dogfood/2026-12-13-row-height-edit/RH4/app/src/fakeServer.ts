// ブラウザの中の擬似サーバー。100,000 件の顧客を持ち、遅延(300〜800ms)と失敗(既定 10 回に 1 回)を入れて返す。
import type { ColumnFilterValue, ServerSideQuery } from '@ishibashi0112/spreadsheet-grid'
import { generateCustomers, type Customer } from './customers'

export const TOTAL_CUSTOMERS = 100_000
const db: Customer[] = generateCustomers(TOTAL_CUSTOMERS)

type ServerLogEntry =
  | { type: 'getRows'; at: number; startIndex: number; endIndex: number; query: string; result: 'ok' | 'fail' | 'abort' }
  | { type: 'save'; at: number; rows: Customer[]; result: 'ok' | 'fail' | 'pending' }

const params = new URLSearchParams(location.search)
export const serverState = {
  failRate: params.has('fail') ? Number(params.get('fail')) : 0.1,
  minDelay: params.has('delay') ? Number(params.get('delay')) : 300,
  maxDelay: params.has('delay') ? Number(params.get('delay')) : 800,
  failNextSave: 0,
  failNextLoad: 0,
  log: [] as ServerLogEntry[],
  pendingSaves: 0,
}

const delay = (signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const ms = serverState.minDelay + Math.random() * (serverState.maxDelay - serverState.minDelay)
    const timer = setTimeout(resolve, ms)
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer)
        reject(signal.reason)
      },
      { once: true },
    )
  })

function shouldFail(kind: 'save' | 'load') {
  if (kind === 'save' && serverState.failNextSave > 0) {
    serverState.failNextSave -= 1
    return true
  }
  if (kind === 'load' && serverState.failNextLoad > 0) {
    serverState.failNextLoad -= 1
    return true
  }
  return Math.random() < serverState.failRate
}

function matchFilter(value: unknown, filter: ColumnFilterValue): boolean {
  switch (filter.kind) {
    case 'text':
    case 'date': {
      const text = String(value ?? '').toLowerCase()
      const v = filter.value.toLowerCase()
      switch (filter.mode) {
        case 'equals':
          return text === v
        case 'startsWith':
          return text.startsWith(v)
        case 'endsWith':
          return text.endsWith(v)
        case 'blank':
          return text === ''
        case 'notBlank':
          return text !== ''
        default:
          return text.includes(v)
      }
    }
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
  let result = db
  const globalText = query.globalText?.toLowerCase()
  if (globalText) {
    result = result.filter((row) => Object.values(row).some((value) => String(value).toLowerCase().includes(globalText)))
  }
  for (const [key, filter] of Object.entries(query.columnFilters ?? {})) {
    result = result.filter((row) => matchFilter(row[key as keyof Customer], filter))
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
      return a.id - b.id
    })
  }
  return result
}

let lastQueryKey: string | null = null
let lastResult: Customer[] = []

export async function fetchCustomers(p: {
  startIndex: number
  endIndex: number
  query: ServerSideQuery
  signal: AbortSignal
}): Promise<{ rows: Customer[]; totalRowCount: number }> {
  const entry: ServerLogEntry = { type: 'getRows', at: Date.now(), startIndex: p.startIndex, endIndex: p.endIndex, query: JSON.stringify(p.query), result: 'ok' }
  serverState.log.push(entry)
  try {
    await delay(p.signal)
  } catch (e) {
    entry.result = 'abort'
    throw e
  }
  if (shouldFail('load')) {
    entry.result = 'fail'
    throw new Error('顧客の取得に失敗しました(擬似サーバー)')
  }
  const queryKey = JSON.stringify(p.query)
  if (queryKey !== lastQueryKey) {
    lastResult = applyQuery(p.query)
    lastQueryKey = queryKey
  }
  // サーバーから届く行は毎回新しいオブジェクト(JSON を通したのと同じ)
  return {
    rows: lastResult.slice(p.startIndex, p.endIndex).map((row) => ({ ...row })),
    totalRowCount: lastResult.length,
  }
}

export async function saveCustomers(rows: Customer[]): Promise<void> {
  const entry: ServerLogEntry = { type: 'save', at: Date.now(), rows: rows.map((r) => ({ ...r })), result: 'pending' }
  serverState.log.push(entry)
  serverState.pendingSaves += 1
  try {
    await delay()
    if (shouldFail('save')) {
      entry.result = 'fail'
      throw new Error('保存に失敗しました(擬似サーバー)')
    }
    for (const row of rows) db[row.id - 1] = { ...row }
    lastQueryKey = null
    entry.result = 'ok'
  } finally {
    serverState.pendingSaves -= 1
  }
}

export function getDbRow(id: number): Customer {
  return { ...db[id - 1] }
}

declare global {
  interface Window {
    __srv: typeof serverState & { getDbRow: typeof getDbRow }
  }
}
window.__srv = Object.assign(serverState, { getDbRow })
