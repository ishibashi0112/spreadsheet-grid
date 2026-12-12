// 受注明細のデータ(種を固定した乱数で、開くたびに同じ)
export type OrderStatus = '受付' | '手配中' | '出荷済' | '取消'

export type OrderLine = {
  id: number
  orderNo: string
  customer: string
  rep: string
  item: string
  qty: number | null
  price: number | null
  discount: number | null
  dueDate: string
  status: OrderStatus
  memo: string
}

export const REPS = ['佐藤', '鈴木', '高橋', '田中', '伊藤', '渡辺'] as const
export const STATUSES: readonly OrderStatus[] = ['受付', '手配中', '出荷済', '取消']
const CUSTOMERS = ['株式会社さくら商事', '有限会社みどり工業', '青葉物産株式会社', '株式会社ひかり電機', '山川食品株式会社', '東西運輸株式会社', '北斗精機株式会社', '株式会社こだま印刷']
const ITEMS = ['A4 コピー用紙', 'トナー(黒)', 'ボールペン 10 本', '段ボール 100 枚', 'ガムテープ', 'クリアファイル 50 枚', '電卓', 'ホワイトボード', 'ファイルボックス', '付箋セット']

function createRandom(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const pick = <T,>(r: () => number, v: readonly T[]): T => v[Math.floor(r() * v.length)]

export function createLines(count: number): OrderLine[] {
  const r = createRandom(20261212)
  return Array.from({ length: count }, (_, i) => {
    const id = i + 1
    const m = 1 + Math.floor(r() * 12)
    const d = 1 + Math.floor(r() * 28)
    return {
      id,
      orderNo: `SO-${String(id).padStart(5, '0')}`,
      customer: pick(r, CUSTOMERS),
      rep: pick(r, REPS),
      item: pick(r, ITEMS),
      qty: 1 + Math.floor(r() * 99),
      price: (1 + Math.floor(r() * 200)) * 50,
      discount: Math.floor(r() * 4) * 5,
      dueDate: `2026-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      status: pick(r, STATUSES),
      memo: r() < 0.2 ? '至急' : '',
    }
  })
}

// 擬似のサーバー(ブラウザ内。遅延と失敗あり)
export const fakeServer = {
  failRate: 0.2,
  async save(lines: OrderLine[]): Promise<{ ok: true; saved: number }> {
    await new Promise((res) => setTimeout(res, 300 + Math.random() * 500))
    if (Math.random() < fakeServer.failRate) throw new Error('サーバーが混み合っています')
    return { ok: true, saved: lines.length }
  },
  async load(count: number): Promise<OrderLine[]> {
    await new Promise((res) => setTimeout(res, 200 + Math.random() * 300))
    return createLines(count)
  },
}
