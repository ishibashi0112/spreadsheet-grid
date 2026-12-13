// 操作の記録(Playwright が window.__log を読む)
export type LogEntry = { type: string; [key: string]: unknown }
export const log: LogEntry[] = []
declare global {
  interface Window {
    __log: LogEntry[]
    __grid: unknown
    __rows: () => unknown[]
    __initialRows: unknown[]
    __setRows: (rows: unknown[]) => void
    __props: Record<string, unknown>
  }
}
window.__log = log
export const push = (type: string, payload: Record<string, unknown> = {}) => {
  log.push({ type, ...payload })
}

// 2 つの行の配列の違い(id で突き合わせる)
export function diffRows<T extends { id: number }>(prev: readonly T[], next: readonly T[]) {
  const prevById = new Map(prev.map((row) => [row.id, row]))
  const nextIds = new Set<number>()
  const changed: { id: number; fields: Record<string, [unknown, unknown]> }[] = []
  const added: number[] = []
  for (const row of next) {
    nextIds.add(row.id)
    const before = prevById.get(row.id)
    if (!before) {
      added.push(row.id)
      continue
    }
    if (before === row) continue
    const fields: Record<string, [unknown, unknown]> = {}
    for (const key of new Set([...Object.keys(before), ...Object.keys(row)])) {
      const a = (before as Record<string, unknown>)[key]
      const b = (row as Record<string, unknown>)[key]
      if (a !== b) fields[key] = [a, b]
    }
    changed.push({ id: row.id, fields })
  }
  const removed = prev.filter((row) => !nextIds.has(row.id)).map((row) => row.id)
  const order = prev.length === next.length && prev.every((row, i) => row.id === next[i].id) ? 'same' : 'changed'
  return { length: next.length, changed, added, removed, order }
}
