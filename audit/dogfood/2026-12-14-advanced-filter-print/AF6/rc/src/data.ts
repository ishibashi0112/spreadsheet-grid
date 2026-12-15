// 受注データ(決まった種から作る。比べるために毎回同じ行)
export type Order = {
  id: string
  customer: string
  owner: string
  area: string
  qty: number | null
  amount: number | null
  orderedAt: string | null
  status: string
  confirmed: boolean
  note: string
}

export const AREAS = ['北海道', '東北', '関東', '中部', '近畿', '中国', '四国', '九州'] as const
export const OWNERS = ['佐藤', '鈴木', '高橋', '田中', '伊藤', '渡辺', '山本'] as const
export const STATUSES = ['見積', '受注', '出荷済', '請求済', '取消'] as const
const COMPANIES = [
  '青葉商事', '富士精工', '北斗物産', '桜井電機', '東和システム', '大和運輸', '光洋化学', '三光産業',
  '日の出食品', '中央建材', '丸善工業', '千代田設計', 'みどり農園', 'あおい薬品', 'さくら印刷', 'Acme Japan',
]
const NOTES = ['', '', '', '至急', '分納', '要確認', '見積再提出', '', '担当変更あり', '']

function mulberry32(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function createOrders(count: number, seed = 42): Order[] {
  const rand = mulberry32(seed)
  const pick = <T,>(list: readonly T[]) => list[Math.floor(rand() * list.length)]
  const rows: Order[] = []
  const base = Date.UTC(2026, 0, 1)
  for (let i = 0; i < count; i++) {
    const day = Math.floor(rand() * 340)
    const d = new Date(base + day * 86400000)
    const qtyBlank = rand() < 0.05
    const amountBlank = rand() < 0.04
    const dateBlank = rand() < 0.03
    const qty = qtyBlank ? null : 1 + Math.floor(rand() * 120)
    rows.push({
      id: `J-${String(i + 1).padStart(4, '0')}`,
      customer: pick(COMPANIES),
      owner: pick(OWNERS),
      area: pick(AREAS),
      qty,
      amount: amountBlank ? null : Math.round((5000 + rand() * 600000) / 100) * 100,
      orderedAt: dateBlank ? null : d.toISOString().slice(0, 10),
      status: pick(STATUSES),
      confirmed: rand() < 0.5,
      note: pick(NOTES),
    })
  }
  return rows
}
