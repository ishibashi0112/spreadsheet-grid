import type { ServerSideDataSource } from '@ishibashi0112/spreadsheet-grid/lazy'

export type Ticket = { id: number; subject: string; owner: string; hours: number; opened: string }
const OWNERS = ['Aiko', 'Ben', 'Chen', 'Dana', 'Eli', 'Fay']
const SUBJECTS = ['Login fails', 'Export is slow', 'Wrong total', 'Broken link', 'Dark mode']
export const ALL: Ticket[] = Array.from({ length: 2000 }, (_, i) => ({
  id: 1000 + i,
  subject: SUBJECTS[i % SUBJECTS.length],
  owner: OWNERS[i % OWNERS.length],
  hours: (i * 7) % 100,
  opened: `2026-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`,
}))
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
type Custom<V> = { kind: 'custom'; value: V } | undefined
declare global { interface Window { __queries: unknown[]; __failOwners: number } }
window.__queries = []
window.__failOwners = 0

// A fake server: it reads the custom values just as they arrive in the query (JSON).
export const dataSource: ServerSideDataSource<Ticket> = {
  async getRows(params) {
    const filters = JSON.parse(JSON.stringify(params.query.columnFilters ?? {})) as Record<string, unknown>
    window.__queries.push(filters)
    await wait(60)
    const owners = (filters.owner as Custom<string[]>)?.value
    const hours = (filters.hours as Custom<[number, number]>)?.value
    const opened = (filters.opened as Custom<[string, string]>)?.value
    const rows = ALL.filter(
      (row) =>
        (!owners || owners.includes(row.owner)) &&
        (!hours || (row.hours >= hours[0] && row.hours <= hours[1])) &&
        (!opened || (row.opened >= opened[0] && row.opened <= opened[1])),
    )
    return { rows: rows.slice(params.startIndex, params.endIndex), totalRowCount: rows.length }
  },
}

export async function loadOwners() {
  await wait(120)
  if (window.__failOwners > 0) {
    window.__failOwners -= 1
    throw new Error('owners')
  }
  return { options: OWNERS.map((owner) => ({ value: owner, label: owner })) }
}