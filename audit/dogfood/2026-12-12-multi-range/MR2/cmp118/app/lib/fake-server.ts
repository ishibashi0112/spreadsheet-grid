// ブラウザの中の擬似サーバー(遅延 300〜800ms、10 回に 1 回失敗)
import { generateInventory, type StockItem } from './inventory';

let db: StockItem[] | null = null;

const wait = () => new Promise((resolve) => setTimeout(resolve, 300 + Math.random() * 500));

// テストのときに失敗の割合を変えられるようにしておく
function failRate(): number {
  if (typeof window !== 'undefined') {
    const forced = (window as unknown as { __failRate?: number }).__failRate;
    if (typeof forced === 'number') return forced;
  }
  return 0.1;
}

export async function fetchInventory(): Promise<StockItem[]> {
  await wait();
  if (Math.random() < failRate()) throw new Error('503 Service Unavailable');
  db ??= generateInventory(8000);
  return db.map((row) => ({ ...row }));
}

export async function saveInventory(changed: StockItem[]): Promise<StockItem[]> {
  await wait();
  if (Math.random() < failRate()) throw new Error('500 Could not save');
  db ??= generateInventory(8000);
  const byId = new Map(changed.map((row) => [row.id, row]));
  db = db.map((row) => byId.get(row.id) ?? row);
  return changed.map((row) => ({ ...row }));
}
