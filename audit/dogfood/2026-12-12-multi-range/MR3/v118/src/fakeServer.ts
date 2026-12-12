// ブラウザの中の擬似サーバー(遅延 300〜800ms、10 回に 1 回失敗)
import { makeTransactions, makeTree, withMonthLabels, type Txn } from './data'

const params = new URLSearchParams(location.search)
const noFail = params.get('nofail') === '1'

const wait = () => new Promise((r) => setTimeout(r, 300 + Math.random() * 500))
const maybeFail = (what: string) => {
  if (!noFail && Math.random() < 0.1) throw new Error(`${what}に失敗しました(サーバーが混み合っています)`)
}

export async function fetchTransactions(kind: 'flat' | 'tree' | 'label', count: number): Promise<Txn[]> {
  await wait()
  maybeFail('明細の取得')
  if (kind === 'tree') return makeTree()
  const rows = makeTransactions(count)
  return kind === 'label' ? withMonthLabels(rows) : rows
}

export async function saveTransactions(changed: Txn[]): Promise<{ saved: number }> {
  await wait()
  maybeFail('保存')
  return { saved: changed.length }
}
