import type { ServerSideDataSource, ServerSideQuery, ColumnFilterValue } from '@ishibashi0112/spreadsheet-grid/lite'
import { makeOrders, type Order } from './data'
const sleep = (ms: number, signal?: AbortSignal) => new Promise<void>((res, rej) => { const t = setTimeout(res, ms); signal?.addEventListener('abort', () => { clearTimeout(t); rej(new DOMException('abort', 'AbortError')) }) })
export const server = {
  rows: makeOrders(5000), readMs: 250, writeMs: 1000, failNext: 0, failRead: 0, random: 0, normalize: false,
  gets: [] as { start: number; end: number; query: ServerSideQuery }[], writes: [] as { rowKey: unknown; changes: unknown; ok: boolean }[], inflight: 0,
}
const str = (v: unknown) => (v == null ? '' : Array.isArray(v) ? v.join('、') : String(v))
function match(v: unknown, f: ColumnFilterValue): boolean {
  const s = str(v)
  if (f.kind === 'set') { const has = Array.isArray(v) ? (v.length ? v.some((x) => f.values.includes(x)) : f.values.includes('')) : f.values.includes(s); return f.mode === 'exclude' ? !has : has }
  if (f.kind === 'text') return s.toLowerCase().includes(f.value.toLowerCase())
  if (f.kind === 'number') { const p = f.parsed; const n = v as number; if (!p) return true; if (p.mode === 'range') return n >= p.min && n <= p.max; if (p.mode === 'comparison') return p.operator === '>=' ? n >= p.value : p.operator === '<=' ? n <= p.value : p.operator === '>' ? n > p.value : p.operator === '<' ? n < p.value : p.operator === '=' ? n === p.value : n !== p.value }
  return true
}
function run(q: ServerSideQuery): Order[] {
  let out = server.rows
  if (q.globalText) { const t = q.globalText.toLowerCase(); out = out.filter((r) => [r.no, r.customer, r.status, r.note].some((x) => x.toLowerCase().includes(t))) }
  for (const [k, f] of Object.entries(q.columnFilters ?? {})) out = out.filter((r) => match(r[k as keyof Order], f))
  const list = q.sort ?? []
  if (list.length) out = [...out].sort((a, b) => { for (const s of list) { const x = a[s.columnKey as keyof Order], y = b[s.columnKey as keyof Order]; const c = typeof x === 'number' && typeof y === 'number' ? x - y : str(x).localeCompare(str(y), 'ja'); if (c) return s.direction === 'desc' ? -c : c } return a.id - b.id })
  return out
}
export const dataSource: ServerSideDataSource<Order> = {
  initialRowCount: 5000, blockSize: 50,
  getRows: async ({ startIndex, endIndex, query, signal }) => {
    server.gets.push({ start: startIndex, end: endIndex, query })
    await sleep(server.readMs, signal)
    if (server.failRead > 0) { server.failRead -= 1; throw new Error('読み込み失敗') }
    const all = run(query)
    return { rows: all.slice(startIndex, endIndex).map((r) => ({ ...r })), totalRowCount: all.length }
  },
  updateRows: async ({ updates }) => {
    server.inflight += 1
    await sleep(server.writeMs)
    server.inflight -= 1
    const fail = server.failNext > 0 || Math.random() < server.random
    if (server.failNext > 0) server.failNext -= 1
    for (const u of updates) server.writes.push({ rowKey: u.rowKey, changes: u.changes, ok: !fail })
    if (fail) throw new Error('サーバーが混み合っています')
    const next = [...server.rows]
    const ret: Order[] = []
    for (const u of updates) {
      const i = next.findIndex((r) => r.id === u.rowKey)
      if (i < 0) throw new Error('行がありません')
      const patch: Record<string, unknown> = {}
      for (const c of u.changes) patch[c.columnKey] = (u.row as unknown as Record<string, unknown>)[c.columnKey]
      next[i] = { ...next[i]!, ...patch } as Order
      if (server.normalize) next[i] = { ...next[i]!, note: next[i]!.note.trim() }
      ret.push(next[i]!)
    }
    server.rows = next
    if (server.normalize) return { rows: ret }
    return {}
  },
}