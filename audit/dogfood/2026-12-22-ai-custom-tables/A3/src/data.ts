import type { ServerSideDataSource } from '@ishibashi0112/spreadsheet-grid/lazy'

export type Ticket = { id: number; subject: string; owner: { id: number; name: string } | null; priority: 1 | 2 | 3; age: number; closed: boolean }
export const PRIORITY = { 1: 'Urgent', 2: 'Normal', 3: 'Low' } as const
const OWNERS = ['Aiko', 'Ben', 'Chen']
const SUBJECTS = ['Login fails', 'Export is slow', 'Wrong total', 'Broken link']
export const db: Ticket[] = Array.from({ length: 1500 }, (_, i) => ({
  id: 1000 + i, subject: SUBJECTS[i % 4], owner: i % 5 === 4 ? null : { id: i % 3, name: OWNERS[i % 3] }, priority: ((i % 3) + 1) as Ticket['priority'], age: (i * 7) % 60, closed: false,
}))
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
export const queries: unknown[] = []
export const dataSource: ServerSideDataSource<Ticket> = {
  async getRows({ query, startIndex, endIndex }) {
    // What reaches the server is JSON.
    const filters = JSON.parse(JSON.stringify(query.columnFilters ?? {})) as Record<string, { value: { olderThan: number } } | undefined>
    queries.push(filters)
    await wait(50)
    const rows = db.filter((row) => !filters.age || row.age > filters.age.value.olderThan)
    return { rows: rows.slice(startIndex, endIndex).map((row) => ({ ...row })), totalRowCount: rows.length }
  },
}
export const closeTickets = async (ids: number[], signal?: AbortSignal) => {
  await wait(40)
  signal?.throwIfAborted()
  for (const row of db) if (ids.includes(row.id)) row.closed = true
}