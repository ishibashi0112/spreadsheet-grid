// ブラウザ内の擬似サーバー。遅延 300〜800ms、10 回に 1 回失敗する。
import type { ServerSideGetRowsParams, ServerSideQuery, ServerSideUpdateRowsParams } from '@ishibashi0112/spreadsheet-grid'
import { applyQuery } from './filterEngine'
import { generateCustomers, type Customer } from './data'

export const customers: Customer[] = generateCustomers()

export type FailMode = 'random' | 'off' | 'always'
export const serverConfig: { failMode: FailMode; minDelay: number; maxDelay: number } = {
  failMode: 'random',
  minDelay: 300,
  maxDelay: 800,
}

export type ServerLogEntry = { at: number; kind: 'getRows' | 'updateRows'; startIndex?: number; endIndex?: number; query?: ServerSideQuery; result: 'ok' | 'fail' | 'abort'; total?: number }
export const serverLog: ServerLogEntry[] = []
;(window as unknown as { __serverLog: ServerLogEntry[] }).__serverLog = serverLog
;(window as unknown as { __serverConfig: typeof serverConfig }).__serverConfig = serverConfig
;(window as unknown as { __customers: Customer[] }).__customers = customers

const SEARCH_KEYS = ['code', 'company', 'contact', 'prefecture', 'region', 'industry', 'note']

const delay = (signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const ms = serverConfig.minDelay + Math.random() * (serverConfig.maxDelay - serverConfig.minDelay)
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

const shouldFail = () => serverConfig.failMode === 'always' || (serverConfig.failMode === 'random' && Math.random() < 0.1)

let lastKey: string | null = null
let lastResult: Customer[] = []

export function runQuery(query: ServerSideQuery): Customer[] {
  const key = JSON.stringify(query)
  if (key !== lastKey) {
    lastResult = applyQuery(customers, query, SEARCH_KEYS)
    lastKey = key
  }
  return lastResult
}

export async function getRows({ startIndex, endIndex, query, signal }: ServerSideGetRowsParams) {
  const entry: ServerLogEntry = { at: performance.now(), kind: 'getRows', startIndex, endIndex, query: structuredClone(query), result: 'ok' }
  serverLog.push(entry)
  try {
    await delay(signal)
  } catch (e) {
    entry.result = 'abort'
    throw e
  }
  if (shouldFail()) {
    entry.result = 'fail'
    throw new Error('サーバーが混み合っています(擬似)')
  }
  const result = runQuery(query)
  entry.total = result.length
  return { rows: result.slice(startIndex, endIndex), totalRowCount: result.length }
}

export async function updateRows({ updates }: ServerSideUpdateRowsParams<Customer>) {
  const entry: ServerLogEntry = { at: performance.now(), kind: 'updateRows', result: 'ok' }
  serverLog.push(entry)
  await delay()
  if (shouldFail()) {
    entry.result = 'fail'
    throw new Error('保存に失敗しました(擬似)')
  }
  for (const u of updates) {
    const target = customers[u.row.id - 1]
    if (target) for (const c of u.changes) (target as Record<string, unknown>)[c.columnKey] = c.newValue
  }
  lastKey = null
}
