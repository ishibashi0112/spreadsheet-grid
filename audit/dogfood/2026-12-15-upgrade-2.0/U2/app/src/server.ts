// ブラウザ内の擬似サーバー(遅延と失敗)
import { createInspections, type Inspection } from './data'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const params = new URLSearchParams(location.search)
const COUNT = Number(params.get('count') ?? 30000)
const FAIL_RATE = Number(params.get('fail') ?? 0.1)
const FETCH_DELAY = Number(params.get('delay') ?? 0)

let db: Inspection[] | null = null

export async function fetchInspections(): Promise<Inspection[]> {
  await wait(FETCH_DELAY || 300 + Math.random() * 400)
  db ??= createInspections(COUNT)
  return db.map((row) => ({ ...row }))
}

export async function saveInspections(changed: Inspection[]): Promise<void> {
  await wait(Number(params.get('savedelay') ?? 0) || 200 + Math.random() * 300)
  if (Math.random() < FAIL_RATE) throw new Error('保存に失敗しました(サーバーが混み合っています)')
  if (!db) return
  const byId = new Map(changed.map((row) => [row.id, row]))
  db = db.map((row) => byId.get(row.id) ?? row)
}
