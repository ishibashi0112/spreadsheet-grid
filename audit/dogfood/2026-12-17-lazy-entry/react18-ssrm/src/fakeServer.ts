// ブラウザの中の擬似サーバー(examples/server-side/src/fakeServer.ts をまねたもの)。
//   遅延・取得の失敗・保存の失敗を画面と window.__app から切り替えられます。
import type { ColumnFilterValue, ServerSideQuery } from '@grid'

export type Order = {
  id: number
  code: string
  customer: string
  category: string
  status: string
  qty: number
  price: number
  orderedAt: string
}

export const TOTAL_ORDERS = 50_000
export const CATEGORIES = ['家電', '食品', '衣料', '書籍', '雑貨']
export const STATUSES = ['受注', '出荷準備', '出荷済', 'キャンセル']
const CUSTOMERS = ['山田商事', '鈴木物産', '佐藤工業', '田中電機', '高橋製作所', '伊藤商店', '渡辺興業', '中村流通']

export const serverSettings = {
  readDelayMs: 400,
  saveDelayMs: 600,
  failReads: false,
  failSaves: false,
}

export const serverStats = {
  getRows: 0,
  getRowsAborted: 0,
  getRowsFailed: 0,
  updateRows: 0,
  updateRowsFailed: 0,
  lastQuery: '' as string,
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

const random = createRandom(20261217)
const pick = <T,>(values: readonly T[]): T => values[Math.floor(random() * values.length)]
const orders: Order[] = Array.from({ length: TOTAL_ORDERS }, (_, index) => ({
  id: index + 1,
  code: `ORD-${String(index + 1).padStart(6, '0')}`,
  customer: pick(CUSTOMERS),
  category: pick(CATEGORIES),
  status: pick(STATUSES),
  qty: 1 + Math.floor(random() * 200),
  price: (1 + Math.floor(random() * 1000)) * 100,
  orderedAt: `2026-${String(1 + Math.floor(random() * 12)).padStart(2, '0')}-${String(1 + Math.floor(random() * 28)).padStart(2, '0')}`,
}))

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

function matchFilter(value: unknown, filter: ColumnFilterValue): boolean {
  switch (filter.kind) {
    case 'text':
    case 'date':
      return String(value ?? '').toLowerCase().includes(filter.value.toLowerCase())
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
        case '>':
          return num > parsed.value
        case '>=':
          return num >= parsed.value
        case '<':
          return num < parsed.value
        case '<=':
          return num <= parsed.value
        case '=':
          return num === parsed.value
        case '!=':
          return num !== parsed.value
      }
      return true
    }
    default:
      return true
  }
}

const collator = new Intl.Collator('ja')

function applyQuery<R extends Record<string, unknown>>(source: R[], query: ServerSideQuery): R[] {
  let result = source
  const globalText = query.globalText?.toLowerCase()
  if (globalText) {
    result = result.filter((row) => Object.values(row).some((value) => String(value).toLowerCase().includes(globalText)))
  }
  for (const [key, filter] of Object.entries(query.columnFilters ?? {})) {
    result = result.filter((row) => matchFilter(row[key], filter))
  }
  const sort = query.sort ?? []
  if (sort.length > 0) {
    result = [...result].sort((a, b) => {
      for (const { columnKey, direction } of sort) {
        const av = a[columnKey]
        const bv = b[columnKey]
        const diff = typeof av === 'number' && typeof bv === 'number' ? av - bv : collator.compare(String(av), String(bv))
        if (diff !== 0) return direction === 'desc' ? -diff : diff
      }
      return 0
    })
  }
  return result
}

let lastQueryKey: string | null = null
let lastResult: Order[] = []

export async function fetchOrders(params: {
  startIndex: number
  endIndex: number
  query: ServerSideQuery
  signal: AbortSignal
}): Promise<{ rows: Order[]; totalRowCount: number }> {
  serverStats.getRows += 1
  await delay(serverSettings.readDelayMs, params.signal)
  if (serverSettings.failReads) {
    serverStats.getRowsFailed += 1
    throw new Error('取得に失敗しました(擬似サーバーの設定)')
  }
  const queryKey = JSON.stringify(params.query)
  serverStats.lastQuery = queryKey
  if (queryKey !== lastQueryKey) {
    lastResult = applyQuery(orders, params.query)
    lastQueryKey = queryKey
  }
  return { rows: lastResult.slice(params.startIndex, params.endIndex), totalRowCount: lastResult.length }
}

export async function saveOrders(rows: Order[]): Promise<void> {
  serverStats.updateRows += 1
  serverStats.lastUpdates = rows
  await delay(serverSettings.saveDelayMs)
  if (serverSettings.failSaves) {
    serverStats.updateRowsFailed += 1
    throw new Error('保存に失敗しました(擬似サーバーの設定)')
  }
  for (const row of rows) orders[row.id - 1] = row
  lastQueryKey = null
}

// 表 2(製品)を serverSide に切り替えたときのための、製品の擬似サーバー。
// クライアントの行をそのまま「サーバーの中身」として扱う(切り替えた時点の写し)。
export function createProductServer<R extends { id: number } & Record<string, unknown>>(snapshot: () => R[]) {
  let saved: R[] | null = null
  const current = () => (saved ??= snapshot().map((row) => ({ ...row })))
  return {
    async getRows(params: { startIndex: number; endIndex: number; query: ServerSideQuery; signal: AbortSignal }) {
      serverStats.getRows += 1
      await delay(serverSettings.readDelayMs, params.signal)
      if (serverSettings.failReads) {
        serverStats.getRowsFailed += 1
        throw new Error('取得に失敗しました(擬似サーバーの設定)')
      }
      const result = applyQuery(current(), params.query)
      return { rows: result.slice(params.startIndex, params.endIndex), totalRowCount: result.length }
    },
    async updateRows(rows: R[]) {
      serverStats.updateRows += 1
      await delay(serverSettings.saveDelayMs)
      if (serverSettings.failSaves) {
        serverStats.updateRowsFailed += 1
        throw new Error('保存に失敗しました(擬似サーバーの設定)')
      }
      const list = current()
      for (const row of rows) {
        const index = list.findIndex((item) => item.id === row.id)
        if (index >= 0) list[index] = row
      }
    },
    rows: () => current(),
  }
}