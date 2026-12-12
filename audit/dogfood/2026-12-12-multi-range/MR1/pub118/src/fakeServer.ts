// ブラウザ内の擬似サーバー(遅延 300〜800ms・10 回に 1 回失敗)
import type { Expense } from './data'

let calls = 0
// テストから失敗を強制できるように
declare global {
  interface Window {
    __forceSaveFail?: boolean
    __forceSaveOk?: boolean
  }
}

export async function saveExpenses(payload: { id: string; columnKeys: string[]; row: Expense }[]): Promise<{ savedIds: string[] }> {
  calls++
  const delay = 300 + Math.random() * 500
  await new Promise((resolve) => setTimeout(resolve, delay))
  const fail = window.__forceSaveFail || (!window.__forceSaveOk && calls % 10 === 0)
  if (fail) throw new Error('サーバーエラー(500)')
  return { savedIds: payload.map((p) => p.id) }
}
