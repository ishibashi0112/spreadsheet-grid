// ブラウザの中の擬似サーバー。列フィルター(ServerSideQuery の columnFilters)と全体の検索を自分で解く。
import type { ColumnFilterValue, ServerSideGetRowsParams, ServerSideQuery } from '@ishibashi0112/spreadsheet-grid'
import type { Order } from './data'

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const id = setTimeout(resolve, ms)
    signal.addEventListener('abort', () => {
      clearTimeout(id)
      reject(new DOMException('aborted', 'AbortError'))
    })
  })

const failEvery = Number(new URLSearchParams(location.search).get('failEvery') ?? '0')

type Cond = { mode: string; value?: unknown; from?: unknown; to?: unknown; operator?: string; min?: number; max?: number }

function cmpNumber(v: unknown, c: Cond | null | undefined): boolean {
  if (!c) return true
  const n = v === null || v === undefined || v === '' ? null : Number(v)
  switch (c.mode) {
    case 'blank':
      return n === null
    case 'notBlank':
      return n !== null
    case 'range':
      return n !== null && n >= (c.min as number) && n <= (c.max as number)
    case 'comparison': {
      if (n === null) return false
      const x = Number(c.value)
      switch (c.operator) {
        case '>': return n > x
        case '>=': return n >= x
        case '<': return n < x
        case '<=': return n <= x
        case '=': return n === x
        case '!=': return n !== x
      }
    }
  }
  return true
}

function cmpText(v: unknown, c: Cond | null | undefined): boolean {
  if (!c) return true
  const s = String(v ?? '').toLowerCase()
  const x = String(c.value ?? '').toLowerCase()
  switch (c.mode) {
    case 'blank': return s === ''
    case 'notBlank': return s !== ''
    case 'equals': return s === x
    case 'startsWith': return s.startsWith(x)
    case 'endsWith': return s.endsWith(x)
    default: return s.includes(x)
  }
}

function cmpDate(v: unknown, c: Cond | null | undefined): boolean {
  if (!c) return true
  const s = v ? String(v).slice(0, 10) : ''
  switch (c.mode) {
    case 'blank': return s === ''
    case 'notBlank': return s !== ''
    case 'range': return s !== '' && s >= String(c.from) && s <= String(c.to)
    case 'onOrAfter': return s !== '' && s >= String(c.value)
    case 'onOrBefore': return s !== '' && s <= String(c.value)
    case 'equals': return s === String(c.value)
    case 'notEquals': return s !== '' && s !== String(c.value)
  }
  return true
}

function inSet(v: unknown, set: { mode?: string; values: string[] } | null | undefined): boolean {
  if (!set) return true
  const hit = set.values.includes(v === null || v === undefined ? '' : String(v))
  return (set.mode ?? 'include') === 'include' ? hit : !hit
}

function withSecond(first: boolean, second: { join: string; condition: Cond } | undefined, test: (c: Cond) => boolean) {
  if (!second) return first
  return second.join === 'or' ? first || test(second.condition) : first && test(second.condition)
}

export function matchColumnFilter(v: unknown, f: ColumnFilterValue): boolean {
  const any = f as unknown as Record<string, unknown> & { kind: string }
  const second = any.second as { join: string; condition: Cond } | undefined
  switch (any.kind) {
    case 'set': return inSet(v, any as never)
    case 'select': return String(v ?? '') === String(any.value)
    case 'text':
    case 'date': {
      const c = { mode: (any.mode as string) ?? 'contains', value: any.value }
      return withSecond(cmpText(v, c), second, (x) => cmpText(v, x))
    }
    case 'number': {
      const parsed = any.parsed as Cond | null
      if (!parsed) return String(v ?? '').includes(String(any.raw))
      return withSecond(cmpNumber(v, parsed), second, (x) => cmpNumber(v, x))
    }
    case 'numberSet':
      return withSecond(cmpNumber(v, any.condition as Cond), second, (x) => cmpNumber(v, x)) && inSet(v, any.set as never)
    case 'textSet':
      return withSecond(cmpText(v, any.condition as Cond), second, (x) => cmpText(v, x)) && inSet(v, any.set as never)
    case 'dateSet':
      return withSecond(cmpDate(v, any.condition as Cond), second, (x) => cmpDate(v, x)) && inSet(v ? String(v).slice(0, 10) : '', any.set as never)
  }
  return true
}

export function applyQuery(rows: Order[], query: ServerSideQuery): Order[] {
  let out = rows
  const filters = query.columnFilters ?? {}
  for (const [key, f] of Object.entries(filters)) {
    out = out.filter((row) => matchColumnFilter(row[key as keyof Order], f))
  }
  const text = (query.globalText ?? '').trim().toLowerCase()
  if (text) out = out.filter((row) => Object.values(row).some((v) => String(v ?? '').toLowerCase().includes(text)))
  for (const s of [...(query.sort ?? [])].reverse()) {
    const dir = s.direction === 'desc' ? -1 : 1
    out = [...out].sort((a, b) => {
      const x = a[s.columnKey as keyof Order]
      const y = b[s.columnKey as keyof Order]
      if (x === y) return 0
      if (x === null || x === '') return 1
      if (y === null || y === '') return -1
      return (x! < y! ? -1 : 1) * dir
    })
  }
  return out
}

export function createFakeServer(all: Order[]) {
  let calls = 0
  return {
    async getRows(p: ServerSideGetRowsParams) {
      calls++
      await sleep(200, p.signal)
      if (failEvery > 0 && calls % failEvery === 0) throw new Error('サーバーが混み合っています')
      const filtered = applyQuery(all, p.query)
      return { rows: filtered.slice(p.startIndex, p.endIndex), totalRowCount: filtered.length }
    },
  }
}
