// ブラウザの中の擬似サーバー(10 万行の受注)。
//   取得は 200〜600ms 待つ。列フィルター(2 つ目の条件・文字の条件の種類を含む)・詳細フィルター・検索・並べ替えをサーバーで解く。
//   受け取った問い合わせは receivedQueries に控える(道具の入力どおりにサーバーへ届いたかを見るため)。
//   保存(updateRows)は failSaves / failNextSaves で失敗させられる。
import type {
  ColumnFilterValue,
  GridAdvancedFilterItem,
  ServerSideQuery,
} from '@ishibashi0112/spreadsheet-grid'

export type Order = {
  id: number
  code: string
  customer: string
  category: string
  status: string
  qty: number
  price: number
  cost: number
  orderedAt: string
  memo: string
}

export const TOTAL_ORDERS = 100_000
export const CATEGORIES = ['家電', '食品', '衣料', '書籍', '雑貨']
export const STATUSES = ['受注', '出荷準備', '出荷済', 'キャンセル']
const CUSTOMERS = ['山田商事', '鈴木物産', '佐藤工業', '田中電機', '高橋製作所', '伊藤商店', '渡辺興業', '中村流通']
const MEMOS = ['', '', '', '至急', '分納可', '要確認', '']

export const serverSettings = {
  minDelayMs: 200,
  maxDelayMs: 600,
  saveDelayMs: 400,
  failSaves: false,
  failNextSaves: 0,
}

export type ReceivedQuery = { t: number; startIndex: number; endIndex: number; query: ServerSideQuery; aborted?: boolean }

export const serverStats = {
  getRows: 0,
  getRowsAborted: 0,
  updateRows: 0,
  updateRowsFailed: 0,
  receivedQueries: [] as ReceivedQuery[],
  lastUpdates: [] as unknown[],
}

function createRandom(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const random = createRandom(20261220)
const pick = <T,>(values: readonly T[]): T => values[Math.floor(random() * values.length)]
const orders: Order[] = Array.from({ length: TOTAL_ORDERS }, (_, index) => {
  const price = (1 + Math.floor(random() * 1000)) * 100
  return {
    id: index + 1,
    code: `ORD-${String(index + 1).padStart(6, '0')}`,
    customer: pick(CUSTOMERS),
    category: pick(CATEGORIES),
    status: pick(STATUSES),
    qty: 1 + Math.floor(random() * 200),
    price,
    cost: Math.round(price * (0.4 + random() * 0.4)),
    orderedAt: `2026-${String(1 + Math.floor(random() * 12)).padStart(2, '0')}-${String(1 + Math.floor(random() * 28)).padStart(2, '0')}`,
    memo: pick(MEMOS),
  }
})

export const getServerOrder = (id: number): Order | undefined => orders[id - 1]

const delay = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason)
      return
    }
    const timer = setTimeout(resolve, ms)
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer)
        serverStats.getRowsAborted += 1
        reject(signal.reason)
      },
      { once: true },
    )
  })

const isBlank = (value: unknown) => value === null || value === undefined || value === ''
const lower = (value: unknown) => String(value ?? '').toLowerCase()

type TextCondition =
  | { mode: 'contains' | 'equals' | 'startsWith' | 'endsWith'; value: string }
  | { mode: 'blank' }
  | { mode: 'notBlank' }

function matchText(value: unknown, condition: TextCondition): boolean {
  if (condition.mode === 'blank') return isBlank(value)
  if (condition.mode === 'notBlank') return !isBlank(value)
  const text = lower(value)
  const needle = condition.value.toLowerCase()
  switch (condition.mode) {
    case 'contains':
      return text.includes(needle)
    case 'equals':
      return text === needle
    case 'startsWith':
      return text.startsWith(needle)
    case 'endsWith':
      return text.endsWith(needle)
  }
}

type NumberCondition =
  | { mode: 'comparison'; operator: '>' | '>=' | '<' | '<=' | '=' | '!='; value: number }
  | { mode: 'range'; min: number; max: number }
  | { mode: 'blank' }
  | { mode: 'notBlank' }

function matchNumber(value: unknown, condition: NumberCondition): boolean {
  if (condition.mode === 'blank') return isBlank(value)
  if (condition.mode === 'notBlank') return !isBlank(value)
  if (isBlank(value)) return false
  const num = Number(value)
  if (condition.mode === 'range') return num >= condition.min && num <= condition.max
  switch (condition.operator) {
    case '>':
      return num > condition.value
    case '>=':
      return num >= condition.value
    case '<':
      return num < condition.value
    case '<=':
      return num <= condition.value
    case '=':
      return num === condition.value
    case '!=':
      return num !== condition.value
  }
}

type DateCondition =
  | { mode: 'range'; from: string; to: string }
  | { mode: 'onOrAfter' | 'onOrBefore' | 'equals' | 'notEquals'; value: string }
  | { mode: 'blank' }
  | { mode: 'notBlank' }
  | { mode: 'preset'; preset: string }

function matchDate(value: unknown, condition: DateCondition): boolean {
  if (condition.mode === 'blank') return isBlank(value)
  if (condition.mode === 'notBlank') return !isBlank(value)
  if (isBlank(value)) return false
  const text = String(value).slice(0, 10)
  switch (condition.mode) {
    case 'range':
      return text >= condition.from && text <= condition.to
    case 'onOrAfter':
      return text >= condition.value
    case 'onOrBefore':
      return text <= condition.value
    case 'equals':
      return text === condition.value
    case 'notEquals':
      return text !== condition.value
    case 'preset':
      // この擬似サーバーは相対の日付を解かない(使わない)
      return true
  }
}

function matchSet(value: unknown, set: { mode?: 'include' | 'exclude' | undefined; values: string[] } | null): boolean {
  if (set === null) return true
  const hit = set.values.includes(String(value ?? ''))
  return set.mode === 'exclude' ? !hit : hit
}

function withSecond<C>(first: boolean, second: { join: 'and' | 'or'; condition: C } | undefined, match: (c: C) => boolean): boolean {
  if (!second) return first
  return second.join === 'or' ? first || match(second.condition) : first && match(second.condition)
}

export function matchFilter(value: unknown, filter: ColumnFilterValue): boolean {
  switch (filter.kind) {
    case 'text':
    case 'date': {
      const first: TextCondition =
        filter.mode === undefined || filter.mode === 'contains' || filter.mode === 'equals' || filter.mode === 'startsWith' || filter.mode === 'endsWith'
          ? { mode: filter.mode ?? 'contains', value: filter.value.trim() }
          : { mode: filter.mode }
      return withSecond(matchText(value, first), filter.second, (c) => matchText(value, c))
    }
    case 'set':
      return matchSet(value, { mode: filter.mode, values: filter.values })
    case 'select':
      return String(value ?? '') === filter.value
    case 'number': {
      if (filter.parsed === null) return String(value ?? '').includes(filter.raw)
      return withSecond(matchNumber(value, filter.parsed), filter.second, (c) => matchNumber(value, c))
    }
    case 'numberSet': {
      const cond = filter.condition === null ? true : withSecond(matchNumber(value, filter.condition), filter.second, (c) => matchNumber(value, c))
      return cond && matchSet(value, filter.set)
    }
    case 'textSet': {
      const cond = filter.condition === null ? true : withSecond(matchText(value, filter.condition), filter.second, (c) => matchText(value, c))
      return cond && matchSet(value, filter.set)
    }
    case 'dateSet': {
      const cond = filter.condition === null ? true : withSecond(matchDate(value, filter.condition), filter.second, (c) => matchDate(value, c))
      return cond && matchSet(value, filter.set)
    }
    default:
      return true
  }
}

function matchAdvanced(row: Record<string, unknown>, item: GridAdvancedFilterItem): boolean {
  if ('items' in item) {
    if (item.items.length === 0) return true
    return item.join === 'or' ? item.items.some((child) => matchAdvanced(row, child)) : item.items.every((child) => matchAdvanced(row, child))
  }
  const hit = matchFilter(row[item.columnKey], item.filter)
  return item.not ? !hit : hit
}

const collator = new Intl.Collator('ja')

function applyQuery(source: Order[], query: ServerSideQuery): Order[] {
  let result = source
  const globalText = query.globalText?.toLowerCase()
  if (globalText) {
    result = result.filter((row) => Object.values(row).some((value) => String(value).toLowerCase().includes(globalText)))
  }
  for (const [key, filter] of Object.entries(query.columnFilters ?? {})) {
    result = result.filter((row) => matchFilter((row as Record<string, unknown>)[key], filter))
  }
  const advanced = query.advancedFilter
  if (advanced) {
    result = result.filter((row) => matchAdvanced(row as Record<string, unknown>, advanced))
  }
  const sort = query.sort ?? []
  if (sort.length > 0) {
    result = [...result].sort((a, b) => {
      for (const { columnKey, direction } of sort) {
        const av = (a as Record<string, unknown>)[columnKey]
        const bv = (b as Record<string, unknown>)[columnKey]
        const diff = typeof av === 'number' && typeof bv === 'number' ? av - bv : collator.compare(String(av), String(bv))
        if (diff !== 0) return direction === 'desc' ? -diff : diff
      }
      return a.id - b.id
    })
  }
  return result
}

let lastQueryKey: string | null = null
let lastResult: Order[] = []

/** サーバーで問い合わせを解いた結果(点検用。待たずに返す)。 */
export function queryServer(query: ServerSideQuery): Order[] {
  return applyQuery(orders, query)
}

export async function fetchOrders(params: {
  startIndex: number
  endIndex: number
  query: ServerSideQuery
  signal: AbortSignal
}): Promise<{ rows: Order[]; totalRowCount: number }> {
  serverStats.getRows += 1
  const record: ReceivedQuery = {
    t: Math.round(performance.now()),
    startIndex: params.startIndex,
    endIndex: params.endIndex,
    query: JSON.parse(JSON.stringify(params.query)) as ServerSideQuery,
  }
  serverStats.receivedQueries.push(record)
  const ms = serverSettings.minDelayMs + Math.random() * (serverSettings.maxDelayMs - serverSettings.minDelayMs)
  try {
    await delay(ms, params.signal)
  } catch (error) {
    record.aborted = true
    throw error
  }
  const queryKey = JSON.stringify(params.query)
  if (queryKey !== lastQueryKey) {
    lastResult = applyQuery(orders, params.query)
    lastQueryKey = queryKey
  }
  return {
    rows: lastResult.slice(params.startIndex, params.endIndex).map((row) => ({ ...row })),
    totalRowCount: lastResult.length,
  }
}

export async function saveOrders(rows: Order[]): Promise<void> {
  serverStats.updateRows += 1
  serverStats.lastUpdates = rows
  await delay(serverSettings.saveDelayMs)
  if (serverSettings.failSaves || serverSettings.failNextSaves > 0) {
    if (serverSettings.failNextSaves > 0) serverSettings.failNextSaves -= 1
    serverStats.updateRowsFailed += 1
    throw new Error('保存に失敗しました(擬似サーバーの設定)')
  }
  for (const row of rows) orders[row.id - 1] = { ...row }
  lastQueryKey = null
}