// 擬似の API(300〜800ms、ときどき失敗)
import type { OrderLine } from './data';

type Ctl = { failNext: boolean; failRate: number; minDelay: number; maxDelay: number; calls: unknown[] };
export const apiCtl: Ctl = { failNext: false, failRate: 0.1, minDelay: 300, maxDelay: 800, calls: [] };
(window as any).__api = apiCtl;

export type SavePayload = {
  insert: OrderLine[];
  update: { id: string; columnKeys: string[]; row: OrderLine }[];
  delete: string[];
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// サーバーは備考の前後の空白を詰めて返す
export async function saveLines(payload: SavePayload): Promise<{ saved: OrderLine[] }> {
  apiCtl.calls.push(JSON.parse(JSON.stringify(payload)));
  await sleep(apiCtl.minDelay + Math.random() * (apiCtl.maxDelay - apiCtl.minDelay));
  const fail = apiCtl.failNext || Math.random() < apiCtl.failRate;
  apiCtl.failNext = false;
  if (fail) throw new Error('保存に失敗しました(サーバーエラー 503)');
  const normalize = (row: OrderLine): OrderLine => ({ ...row, note: (row.note ?? '').trim() });
  return { saved: [...payload.insert, ...payload.update.map((u) => u.row)].map(normalize) };
}
