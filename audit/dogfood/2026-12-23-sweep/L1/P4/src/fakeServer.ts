// ブラウザの中の擬似サーバー。80,000 件の顧客を持ち、遅延(200〜1500ms)・ときどき失敗つきで返す。
// 実際のアプリではここが API(fetch)で、サーバーは query を WHERE / ORDER BY に、startIndex / endIndex を OFFSET / LIMIT に読み替える。
import type {
  ColumnFilterValue,
  GridAdvancedFilterItem,
  ServerSideQuery,
} from '@ishibashi0112/spreadsheet-grid'

export type Customer = {
  id: number
  code: string
  name: string
  prefecture: string
  city: string
  rank: string
  status: string
  salesRep: string
  annualSales: number | null
  creditLimit: number
  lastOrderDate: string
  email: string
  phone: string
  note: string
}

export const TOTAL_CUSTOMERS = 80_000
export const PREFECTURES = ['北海道', '宮城県', '東京都', '神奈川県', '埼玉県', '千葉県', '愛知県', '大阪府', '京都府', '兵庫県', '広島県', '福岡県', '沖縄県']
export const RANKS = ['S', 'A', 'B', 'C']
export const STATUSES = ['取引中', '休眠', '解約', '見込み']
export const SALES_REPS = ['佐藤', '鈴木', '高橋', '田中', '伊藤', '渡辺', '山本', '中村']
const CITIES = ['中央区', '北区', '南区', '東区', '西区', '港区', '緑区', '若葉区']
const COMPANY_HEADS = ['山田', '鈴木', '佐藤', '田中', '高橋', '伊藤', '渡辺', '中村', '小林', '加藤', '吉田', '山口', '松本', '井上', '木村']
const COMPANY_TAILS = ['商事', '物産', '工業', '電機', '製作所', '商店', '興業', '流通', 'システム', 'ホールディングス']

function createRandom(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const random = createRandom(20261217)
const pick = <T,>(values: readonly T[]): T => values[Math.floor(random() * values.length)]

const customers: Customer[] = Array.from({ length: TOTAL_CUSTOMERS }, (_, index) => {
  const id = index + 1
  const month = 1 + Math.floor(random() * 12)
  const day = 1 + Math.floor(random() * 28)
  const year = 2024 + Math.floor(random() * 3)
  return {
    id,
    code: `C-${String(id).padStart(6, '0')}`,
    name: `${pick(COMPANY_HEADS)}${pick(COMPANY_TAILS)} ${id}`,
    prefecture: pick(PREFECTURES),
    city: random() < 0.05 ? '' : pick(CITIES),
    rank: pick(RANKS),
    status: pick(STATUSES),
    salesRep: pick(SALES_REPS),
    annualSales: random() < 0.03 ? null : (1 + Math.floor(random() * 5000)) * 100_000,
    creditLimit: (1 + Math.floor(random() * 100)) * 100_000,
    lastOrderDate: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    email: `info${id}@example.co.jp`,
    phone: `03-${String(1000 + (id % 9000)).padStart(4, '0')}-${String(id % 10000).padStart(4, '0')}`,
    note: random() < 0.1 ? '要フォロー' : '',
  }
})

// ---- 設定(画面から切り替え)
export const serverConfig = {
  minDelay: 200,
  maxDelay: 1500,
  readFailRate: 0, // 0〜1
  failReadsAlways: false,
  failSaves: false,
  saveFailRate: 0,
  saveDelay: [300, 900] as [number, number],
  ignoreAbort: false, // signal を見ないサーバー(よくある実装)の代わり
  delayQueue: [] as number[], // 次の getRows の待ち時間を順に決める(試験用)
}

// ---- 記録(テストから読む)
export type ServerLogEntry =
  | { type: 'getRows'; at: number; startIndex: number; endIndex: number; query: ServerSideQuery; result?: 'ok' | 'fail' | 'abort'; total?: number }
  | { type: 'updateRows'; at: number; rows: { id: number; changes: unknown }[]; result?: 'ok' | 'fail' }
export const serverLog: ServerLogEntry[] = []
;(globalThis as unknown as { __serverLog: ServerLogEntry[] }).__serverLog = serverLog
;(globalThis as unknown as { __serverConfig: typeof serverConfig }).__serverConfig = serverConfig
;(globalThis as unknown as { __customers: Customer[] }).__customers = customers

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
        reject(signal.reason)
      },
      { once: true },
    )
  })

const randomDelay = () => serverConfig.minDelay + Math.random() * (serverConfig.maxDelay - serverConfig.minDelay)

// ---- 条件の判定
const isBlank = (value: unknown) => value === null || value === undefined || value === ''
const toText = (value: unknown) => (value === null || value === undefined ? '' : String(value))

type TextCond = { mode: 'contains' | 'equals' | 'startsWith' | 'endsWith'; value: string } | { mode: 'blank' } | { mode: 'notBlank' }
function matchText(value: unknown, cond: TextCond): boolean {
  if (cond.mode === 'blank') return isBlank(value)
  if (cond.mode === 'notBlank') return !isBlank(value)
  const text = toText(value).toLowerCase()
  const needle = cond.value.trim().toLowerCase()
  switch (cond.mode) {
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

type NumCond =
  | { mode: 'comparison'; operator: '>' | '>=' | '<' | '<=' | '=' | '!='; value: number }
  | { mode: 'range'; min: number; max: number }
  | { mode: 'blank' }
  | { mode: 'notBlank' }
function matchNumber(value: unknown, cond: NumCond): boolean {
  if (cond.mode === 'blank') return isBlank(value)
  if (cond.mode === 'notBlank') return !isBlank(value)
  if (isBlank(value)) return false
  const num = Number(value)
  if (cond.mode === 'range') return num >= cond.min && num <= cond.max
  switch (cond.operator) {
    case '>':
      return num > cond.value
    case '>=':
      return num >= cond.value
    case '<':
      return num < cond.value
    case '<=':
      return num <= cond.value
    case '=':
      return num === cond.value
    case '!=':
      return num !== cond.value
  }
}

const todayKey = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

type DateCond =
  | { mode: 'range'; from: string; to: string }
  | { mode: 'onOrAfter' | 'onOrBefore' | 'equals' | 'notEquals'; value: string }
  | { mode: 'blank' }
  | { mode: 'notBlank' }
  | { mode: 'preset'; preset: string }
function matchDate(value: unknown, cond: DateCond): boolean {
  if (cond.mode === 'blank') return isBlank(value)
  if (cond.mode === 'notBlank') return !isBlank(value)
  if (isBlank(value)) return false
  const v = toText(value).slice(0, 10)
  switch (cond.mode) {
    case 'range':
      return (!cond.from || v >= cond.from) && (!cond.to || v <= cond.to)
    case 'onOrAfter':
      return v >= cond.value
    case 'onOrBefore':
      return v <= cond.value
    case 'equals':
      return v === cond.value
    case 'notEquals':
      return v !== cond.value
    case 'preset': {
      const today = todayKey()
      if (cond.preset === 'today') return v === today
      if (cond.preset === 'thisMonth') return v.slice(0, 7) === today.slice(0, 7)
      if (cond.preset === 'last30days') {
        const d = new Date()
        d.setDate(d.getDate() - 29)
        const from = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
        return v >= from && v <= today
      }
      return true
    }
  }
}

function matchSet(value: unknown, set: { mode?: 'include' | 'exclude' | undefined; values: string[] } | null): boolean {
  if (!set) return true
  const hit = set.values.includes(toText(value))
  return set.mode === 'exclude' ? !hit : hit
}

function withSecond<C>(first: boolean, second: { join: 'and' | 'or'; condition: C } | undefined, match: (c: C) => boolean): boolean {
  if (!second) return first
  return second.join === 'and' ? first && match(second.condition) : first || match(second.condition)
}

export const unknownFilterKinds: string[] = []

export function matchFilter(value: unknown, filter: ColumnFilterValue): boolean {
  switch (filter.kind) {
    case 'text':
    case 'date': {
      const cond: TextCond =
        filter.mode === 'blank' || filter.mode === 'notBlank'
          ? { mode: filter.mode }
          : { mode: filter.mode ?? 'contains', value: filter.value }
      return withSecond(matchText(value, cond), filter.second as { join: 'and' | 'or'; condition: TextCond } | undefined, (c) => matchText(value, c))
    }
    case 'textSet': {
      const cond = filter.condition
      const first = cond ? withSecond(matchText(value, cond), filter.second, (c) => matchText(value, c)) : true
      return first && matchSet(value, filter.set)
    }
    case 'number': {
      if (filter.parsed === null) return toText(value).includes(filter.raw)
      return withSecond(matchNumber(value, filter.parsed), filter.second as { join: 'and' | 'or'; condition: NumCond } | undefined, (c) => matchNumber(value, c))
    }
    case 'numberSet': {
      const cond = filter.condition
      const first = cond ? withSecond(matchNumber(value, cond), filter.second, (c) => matchNumber(value, c)) : true
      return first && matchSet(value, filter.set)
    }
    case 'dateSet': {
      const cond = filter.condition
      const first = cond ? withSecond(matchDate(value, cond), filter.second, (c) => matchDate(value, c)) : true
      return first && matchSet(toText(value).slice(0, 10), filter.set)
    }
    case 'set':
      return matchSet(value, filter)
    case 'select':
      return toText(value) === filter.value
    default:
      unknownFilterKinds.push(filter.kind)
      return true
  }
}

function matchAdvanced(customer: Customer, item: GridAdvancedFilterItem): boolean {
  if ('items' in item) {
    if (item.items.length === 0) return true
    return item.join === 'and' ? item.items.every((child) => matchAdvanced(customer, child)) : item.items.some((child) => matchAdvanced(customer, child))
  }
  const value = customer[item.columnKey as keyof Customer]
  const hit = matchFilter(value, item.filter)
  return item.not ? !hit : hit
}

const collator = new Intl.Collator('ja')

function applyQuery(query: ServerSideQuery): Customer[] {
  let result = customers
  const globalText = query.globalText?.trim().toLowerCase()
  if (globalText) {
    result = result.filter((c) => Object.values(c).some((value) => toText(value).toLowerCase().includes(globalText)))
  }
  for (const [key, filter] of Object.entries(query.columnFilters ?? {})) {
    result = result.filter((c) => matchFilter(c[key as keyof Customer], filter))
  }
  if (query.advancedFilter) {
    const advanced = query.advancedFilter
    result = result.filter((c) => matchAdvanced(c, advanced))
  }
  const sort = query.sort ?? []
  if (sort.length > 0) {
    result = [...result].sort((a, b) => {
      for (const { columnKey, direction } of sort) {
        const av = a[columnKey as keyof Customer]
        const bv = b[columnKey as keyof Customer]
        // 空は末尾
        if (isBlank(av) && isBlank(bv)) continue
        if (isBlank(av)) return 1
        if (isBlank(bv)) return -1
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

export async function fetchCustomers(params: {
  startIndex: number
  endIndex: number
  query: ServerSideQuery
  signal: AbortSignal
}): Promise<{ rows: Customer[]; totalRowCount: number }> {
  const entry: ServerLogEntry = {
    type: 'getRows',
    at: performance.now(),
    startIndex: params.startIndex,
    endIndex: params.endIndex,
    query: JSON.parse(JSON.stringify(params.query)),
  }
  serverLog.push(entry)
  try {
    const ms = serverConfig.delayQueue.length > 0 ? serverConfig.delayQueue.shift()! : randomDelay()
    await delay(ms, serverConfig.ignoreAbort ? undefined : params.signal)
  } catch (error) {
    entry.result = 'abort'
    throw error
  }
  if (serverConfig.failReadsAlways || Math.random() < serverConfig.readFailRate) {
    entry.result = 'fail'
    throw new Error('取得に失敗しました(擬似サーバー)')
  }
  const queryKey = JSON.stringify(params.query)
  if (queryKey !== lastQueryKey) {
    lastResult = applyQuery(params.query)
    lastQueryKey = queryKey
  }
  entry.result = 'ok'
  entry.total = lastResult.length
  // 返すのは写し(グリッドがキャッシュする行と、サーバーの「DB」の行を分ける)
  return {
    rows: lastResult.slice(params.startIndex, params.endIndex).map((c) => ({ ...c })),
    totalRowCount: lastResult.length,
  }
}

export async function saveCustomers(rows: { id: number; changes: Partial<Customer> }[]): Promise<void> {
  const entry: ServerLogEntry = { type: 'updateRows', at: performance.now(), rows: rows.map((r) => ({ id: r.id, changes: r.changes })) }
  serverLog.push(entry)
  const [min, max] = serverConfig.saveDelay
  // 失敗するかは受け取った時点で決める(画面の切り替えを待ちの間にしても変わらない)
  const willFail = serverConfig.failSaves || Math.random() < serverConfig.saveFailRate
  await delay(min + Math.random() * (max - min))
  if (willFail) {
    entry.result = 'fail'
    throw new Error('保存に失敗しました(擬似サーバー)')
  }
  for (const row of rows) {
    const target = customers[row.id - 1]
    if (target) Object.assign(target, row.changes)
  }
  lastQueryKey = null
  entry.result = 'ok'
}

export function getCustomerFromDb(id: number): Customer | undefined {
  const c = customers[id - 1]
  return c ? { ...c } : undefined
}

export type ContactHistory = { date: string; channel: string; memo: string }
export async function fetchContactHistory(id: number, signal?: AbortSignal): Promise<ContactHistory[]> {
  await delay(200 + (id % 5) * 100, signal)
  const r = createRandom(id)
  return Array.from({ length: 1 + Math.floor(r() * 5) }, (_, i) => ({
    date: `2026-${String(1 + Math.floor(r() * 12)).padStart(2, '0')}-${String(1 + Math.floor(r() * 28)).padStart(2, '0')}`,
    channel: ['電話', 'メール', '訪問', 'Web 会議'][Math.floor(r() * 4)],
    memo: ['見積を送付', '定例の打ち合わせ', '請求の確認', '新製品の案内', '与信の見直し'][Math.floor(r() * 5)] + ` (${i + 1})`,
  }))
}
