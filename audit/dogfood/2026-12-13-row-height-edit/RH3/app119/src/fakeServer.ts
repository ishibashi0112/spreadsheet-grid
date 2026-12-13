// ブラウザ内の擬似サーバー。遅延 300〜800ms・10 回に 1 回失敗。
import { generateTxns, type Txn } from './data';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const jitter = () => 300 + Math.random() * 500;

export const serverLog: { kind: string; ids: number[]; ok: boolean; at: number }[] = [];
let failEvery = 10;
let counter = 0;

export function setFailEvery(n: number) {
  failEvery = n;
}

export async function fetchLedger(count: number, opts: { tree?: boolean } = {}): Promise<Txn[]> {
  await sleep(jitter());
  const rows = generateTxns(count, opts);
  serverLog.push({ kind: 'fetch', ids: [], ok: true, at: Date.now() });
  return rows;
}

export async function saveTxn(row: Txn): Promise<Txn> {
  await sleep(jitter());
  counter += 1;
  const ok = failEvery <= 0 ? true : counter % failEvery !== 0;
  serverLog.push({ kind: 'save', ids: [row.id], ok, at: Date.now() });
  if (!ok) throw new Error(`サーバーが保存を受け付けませんでした(No.${row.id})`);
  return row;
}
