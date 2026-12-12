// ブラウザの中の擬似サーバー(遅延 300〜800ms・10 回に 1 回失敗)
import { createShifts, type Shift } from './data'

const db = new Map<string, Shift>()
for (const s of createShifts(20_000)) db.set(s.id, s)

const wait = () => new Promise((r) => setTimeout(r, 300 + Math.random() * 500))
const failRate = () => Number(new URLSearchParams(location.search).get('fail') ?? '0.1')

export async function fetchShifts(): Promise<Shift[]> {
  await wait()
  return [...db.values()].map((s) => ({ ...s }))
}

export async function saveShifts(rows: Shift[]): Promise<void> {
  await wait()
  if (Math.random() < failRate()) throw new Error('サーバーエラー(500)')
  for (const r of rows) db.set(r.id, { ...r })
}
