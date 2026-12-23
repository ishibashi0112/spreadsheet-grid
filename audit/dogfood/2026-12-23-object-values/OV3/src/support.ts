import type { GridPasteSkippedParams, SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid-solid'
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid-solid/locales/en'

export type Person = { id: number; name: string }
export type Task = { id: number; title: string; owner: Person | null }
export type Project = {
  id: number
  title: string
  owner: Person | null
  lead: Person | null
  note: string | { ref: string } | null
  memo: string
  due: Date | null
  tags: string[]
  qty: number
}
export const PEOPLE: Person[] = [
  { id: 1, name: 'Tanaka' },
  { id: 2, name: 'Sato' },
  { id: 3, name: 'Aoki' },
]
export const TASKS: Task[] = [
  { id: 101, title: 'Design', owner: PEOPLE[1] },
  { id: 102, title: 'Build', owner: null },
  { id: 103, title: 'Test', owner: PEOPLE[0] },
  { id: 104, title: 'Ship', owner: PEOPLE[2] },
  { id: 105, title: 'Sato', owner: PEOPLE[1] },
]
// 同じ名前(Tanaka が 2 人)と null を含む
export const makeProjects = (): Project[] =>
  [
    { id: 1, name: 'Tanaka' },
    { id: 9, name: 'Tanaka' },
    null,
    { id: 2, name: 'Sato' },
    { id: 3, name: 'Aoki' },
    { id: 2, name: 'Sato' },
  ].map((owner, i) => ({
    id: i + 1,
    title: `Project ${i + 1}`,
    owner,
    lead: { id: 50 + i, name: `Lead${i}` },
    note: i === 1 ? { ref: 'R-1' } : `note ${i}`,
    memo: ['alpha', 'beta', 'Sato memo', 'delta', 'alpha', 'zeta'][i],
    due: new Date(2026, 0, 10 + i),
    tags: i % 2 ? ['go'] : ['ts', 'go'],
    qty: (i + 1) * 10,
  }))

type Probe = { rows?: () => readonly unknown[]; grid?: SpreadsheetGridHandle<never>; skipped: unknown[]; changes: number }
const probe: Probe = { skipped: [], changes: 0 }
;(window as unknown as { probe: Probe }).probe = probe
export const expose = (part: Partial<Probe>) => Object.assign(probe, part)
export const onPasteSkipped = <T extends object>({ cells }: GridPasteSkippedParams<T>) => {
  probe.skipped.push(...cells.map(({ rowKey, columnKey, text, reason, message }) => ({ rowKey, columnKey, text, reason, message })))
}
export const common = () => ({ localeText: localeTextEn, onPasteSkipped, height: 320, fillHandle: true, find: { replace: true } })
