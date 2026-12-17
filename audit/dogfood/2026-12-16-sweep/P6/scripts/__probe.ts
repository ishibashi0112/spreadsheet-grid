// 点検用の記録(1.0 と 2.0 で同じものを入れる)。通知の順番と引数の要約を window.__log へ積む。
type AnyRec = Record<string, unknown>
type W = { __log?: unknown[]; __prevRows?: Record<string, readonly AnyRec[]> }
const w = window as unknown as W
w.__log = w.__log ?? []
w.__prevRows = w.__prevRows ?? {}

function short(v: unknown): unknown {
  if (v === undefined) return '<undef>'
  if (v instanceof Date) return `Date(${v.toISOString()})`
  if (typeof v === 'number' && !Number.isFinite(v)) return String(v)
  if (Array.isArray(v)) return v.length > 12 ? `[${v.length} items]` : v.map(short)
  return v
}

export function plog(name: string, arg?: unknown, extraArgs = 0) {
  w.__log!.push({ name, arg, ...(extraArgs ? { extraArgs } : {}) })
}

export function cellRef(c: unknown) {
  if (!c) return null
  const r = c as AnyRec
  return { rowKey: r.rowKey, columnKey: r.columnKey, rowIndex: r.rowIndex, colIndex: r.colIndex, value: short(r.value) }
}

export function rowsDiff(name: string, next: readonly AnyRec[], key: (r: AnyRec) => string) {
  const prev = w.__prevRows![name] ?? []
  w.__prevRows![name] = next
  const pm = new Map(prev.map((r) => [key(r), r]))
  const nm = new Map(next.map((r) => [key(r), r]))
  const changed: AnyRec[] = []
  for (const [k, r] of nm) {
    const p = pm.get(k)
    if (!p || p === r) continue
    const fields: AnyRec = {}
    for (const f of new Set([...Object.keys(p), ...Object.keys(r)])) {
      const a = p[f]
      const b = r[f]
      if (a !== b && JSON.stringify(a) !== JSON.stringify(b)) fields[f] = [short(a), short(b)]
    }
    changed.push({ key: k, fields })
  }
  const added = [...nm.keys()].filter((k) => !pm.has(k))
  const removed = [...pm.keys()].filter((k) => !nm.has(k))
  const orderChanged = prev.length === next.length && prev.some((r, i) => key(r) !== key(next[i]))
  return { len: next.length, changed, added, removed, orderChanged }
}

export function seedRows(name: string, rows: readonly AnyRec[]) {
  if (!w.__prevRows![name]) w.__prevRows![name] = rows
}

export function ctxParams(p: unknown) {
  const r = p as AnyRec
  const t = (r.target ?? {}) as AnyRec
  return {
    target: { rowKey: t.rowKey, columnKey: t.columnKey, rowIndex: t.rowIndex, colIndex: t.colIndex, kind: t.kind },
    isTargetSelected: r.isTargetSelected,
    selection: r.selection,
    activeCell: r.activeCell,
    keys: Object.keys(r).sort(),
  }
}

export function colsSummary(cols: readonly AnyRec[]) {
  return cols.map((c) => [c.key, c.pinned ?? '', c.visible === false ? 'hidden' : '', c.rowGroup ? 'group' : '', c.width].join(':'))
}
