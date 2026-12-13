// ブラウザの中の擬似サーバー。遅延 300〜800ms、10 回に 1 回失敗する。
import type { Order } from './data'

export type SavePayload = { id: number; columnKeys: string[]; row: Order }[]

declare global {
  interface Window {
    // テストから失敗 / 成功を決めるための口(undefined なら 10 回に 1 回失敗)
    __forceSaveResult?: 'ok' | 'fail' | undefined
    __serverLog?: SavePayload[]
  }
}

const serverRows = new Map<number, Order>()

export function seedServer(rows: Order[]) {
  serverRows.clear()
  for (const row of rows) serverRows.set(row.id, row)
}

export async function saveOrders(payload: SavePayload): Promise<{ savedIds: number[] }> {
  const delay = 300 + Math.random() * 500
  await new Promise((resolve) => setTimeout(resolve, delay))
  const forced = window.__forceSaveResult
  const fail = forced === 'fail' || (forced === undefined && Math.random() < 0.1)
  ;(window.__serverLog ??= []).push(payload)
  if (fail) throw new Error('サーバーが混み合っています(擬似エラー)')
  for (const item of payload) serverRows.set(item.id, item.row)
  return { savedIds: payload.map((item) => item.id) }
}

export function getServerRow(id: number) {
  return serverRows.get(id)
}
