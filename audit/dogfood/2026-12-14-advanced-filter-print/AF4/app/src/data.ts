// 顧客台帳のデータ(擬似)。200,000 件を決まった種から作る。
export type Customer = {
  id: number
  code: string
  company: string
  contact: string
  prefecture: string
  region: string
  industry: string
  rank: string
  annualSales: number | null
  employees: number | null
  registeredAt: string
  lastDealAt: string
  active: boolean
  note: string
}

export const TOTAL_CUSTOMERS = 200_000

export const REGIONS = ['北海道', '東北', '関東', '中部', '近畿', '中国', '四国', '九州']
export const PREFECTURES_BY_REGION: Record<string, string[]> = {
  北海道: ['北海道'],
  東北: ['宮城県', '福島県', '青森県'],
  関東: ['東京都', '神奈川県', '埼玉県', '千葉県'],
  中部: ['愛知県', '静岡県', '新潟県'],
  近畿: ['大阪府', '京都府', '兵庫県'],
  中国: ['広島県', '岡山県'],
  四国: ['香川県', '愛媛県'],
  九州: ['福岡県', '熊本県', '沖縄県'],
}
export const PREFECTURES = REGIONS.flatMap((r) => PREFECTURES_BY_REGION[r])
export const INDUSTRIES = ['製造', '小売', '卸売', '建設', 'IT', '医療', '物流', '飲食', '不動産', '金融']
export const RANKS = ['S', 'A', 'B', 'C']
const FAMILY = ['山田', '鈴木', '佐藤', '田中', '高橋', '伊藤', '渡辺', '中村', '小林', '加藤', '吉田', '山本', '松本', '井上', '木村']
const GIVEN = ['太郎', '花子', '一郎', '美咲', '健太', '陽子', '翔', 'さくら', '大輔', '真由美']
const COMPANY_HEAD = ['東洋', '日本', '大和', '富士', '三和', '北斗', '青葉', '光', 'みらい', 'さくら', 'ABC', 'Global']
const COMPANY_TAIL = ['商事', '物産', '工業', '電機', '製作所', '商店', '興業', '流通', 'システム', 'ホールディングス']
const NOTES = ['', '', '', '', '', '', '請求書は月末締め', '紙の請求書を希望', '担当者変更あり', '与信確認中', '要フォロー', 'VIP 対応', '電話は午前中のみ']

function createRandom(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0')

export function generateCustomers(count = TOTAL_CUSTOMERS, seed = 20261214): Customer[] {
  const random = createRandom(seed)
  const pick = <T,>(values: readonly T[]): T => values[Math.floor(random() * values.length)]
  const out: Customer[] = new Array(count)
  for (let i = 0; i < count; i++) {
    const region = pick(REGIONS)
    const prefecture = random() < 0.02 ? '' : pick(PREFECTURES_BY_REGION[region])
    const year = 2015 + Math.floor(random() * 11)
    const registeredAt = `${year}-${pad(1 + Math.floor(random() * 12))}-${pad(1 + Math.floor(random() * 28))}`
    const lastDealAt = random() < 0.15 ? '' : `2026-${pad(1 + Math.floor(random() * 12))}-${pad(1 + Math.floor(random() * 28))}`
    out[i] = {
      id: i + 1,
      code: `C-${pad(i + 1, 6)}`,
      company: `${pick(COMPANY_HEAD)}${pick(COMPANY_TAIL)}${random() < 0.3 ? '株式会社' : ''}`,
      contact: random() < 0.05 ? '' : `${pick(FAMILY)} ${pick(GIVEN)}`,
      prefecture,
      region,
      industry: pick(INDUSTRIES),
      rank: pick(RANKS),
      annualSales: random() < 0.05 ? null : Math.floor(random() * 500_000) * 10,
      employees: random() < 0.03 ? null : 1 + Math.floor(random() * 2000),
      registeredAt,
      lastDealAt,
      active: random() < 0.8,
      note: pick(NOTES),
    }
  }
  return out
}
