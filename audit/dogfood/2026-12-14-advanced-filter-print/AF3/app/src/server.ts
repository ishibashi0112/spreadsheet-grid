// ブラウザの中の擬似サーバー(遅延と失敗)
import { generateEntries, type Entry } from './data';

const params = new URLSearchParams(location.search);
const FAIL_RATE = params.has('fail') ? Number(params.get('fail')) : 0.1;
export const ROW_COUNT = params.has('rows') ? Number(params.get('rows')) : 1_000_000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let db: Entry[] | null = null;

export async function fetchEntries(): Promise<Entry[]> {
  await sleep(300 + Math.random() * 500);
  if (Math.random() < FAIL_RATE) throw new Error('サーバーに接続できませんでした(503)');
  if (!db) db = generateEntries(ROW_COUNT);
  return db.slice();
}

export async function saveEntries(changed: Entry[]): Promise<{ saved: number }> {
  await sleep(200 + Math.random() * 400);
  if (Math.random() < FAIL_RATE) throw new Error('保存に失敗しました(500)');
  if (db) {
    const byId = new Map(changed.map((r) => [r.id, r]));
    db = db.map((r) => byId.get(r.id) ?? r);
  }
  return { saved: changed.length };
}
