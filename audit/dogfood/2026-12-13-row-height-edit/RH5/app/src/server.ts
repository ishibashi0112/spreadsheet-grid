// ブラウザの中の擬似サーバー(遅延 300〜800ms・保存は 10 回に 1 回失敗)
import { createInspections, type Inspection } from './data'

const params = new URLSearchParams(location.search)
const COUNT = Number(params.get('count') ?? 20000)
// 失敗の割合(テストで固定できるように)
const FAIL_RATE = Number(params.get('fail') ?? 0.1)

let db: Inspection[] | undefined
const wait = () => new Promise((r) => setTimeout(r, 300 + Math.random() * 500))

export async function fetchInspections(): Promise<Inspection[]> {
  await wait()
  db ??= createInspections(COUNT)
  return db.map((row) => ({ ...row }))
}

export type SaveLog = { at: number; rows: Inspection[]; ok: boolean }
export const saveLog: SaveLog[] = []

export async function saveInspections(rows: Inspection[]): Promise<Inspection[]> {
  await wait()
  const ok = Math.random() >= FAIL_RATE
  saveLog.push({ at: Date.now(), rows: rows.map((r) => ({ ...r })), ok })
  if (!ok) throw new Error('サーバーが混み合っています(503)')
  db ??= createInspections(COUNT)
  for (const row of rows) {
    const i = db.findIndex((r) => r.id === row.id)
    if (i >= 0) db[i] = { ...row }
  }
  return rows.map((r) => ({ ...r }))
}
