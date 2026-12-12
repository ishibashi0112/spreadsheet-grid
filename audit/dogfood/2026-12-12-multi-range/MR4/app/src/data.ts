// 顧客データの生成(擬似のサーバーと clientSide の表で共用)
export type Customer = {
  id: number
  code: string
  name: string
  contact: string
  prefecture: string
  rank: string
  creditLimit: number
  sales: number
  lastDealAt: string
  memo: string
}

export const PREFECTURES = ['北海道', '宮城県', '東京都', '神奈川県', '埼玉県', '千葉県', '愛知県', '大阪府', '京都府', '兵庫県', '広島県', '福岡県', '沖縄県']
export const RANKS = ['S', 'A', 'B', 'C']
const COMPANY_HEADS = ['山田', '鈴木', '佐藤', '田中', '高橋', '伊藤', '渡辺', '中村', '小林', '加藤', '吉田', '山口', '松本', '井上', '木村']
const COMPANY_TAILS = ['商事', '物産', '工業', '電機', '製作所', '商店', '興業', '流通', '建設', '食品', 'システムズ', 'ホールディングス']
const GIVEN = ['太郎', '花子', '一郎', '美咲', '健太', '陽菜', '大輔', '結衣', '翔', 'さくら', '拓也', '葵']
const MEMOS = ['', '', '', '要フォロー', '年末に訪問', '請求書は郵送', '担当変更あり', '与信見直し中', 'キーマンは部長', '支払いサイト 60 日']

export function createRandom(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function generateCustomers(count: number, seed: number, prefix = 'C'): Customer[] {
  const random = createRandom(seed)
  const pick = <T,>(values: readonly T[]): T => values[Math.floor(random() * values.length)]
  return Array.from({ length: count }, (_, index) => {
    const head = pick(COMPANY_HEADS)
    return {
      id: index + 1,
      code: `${prefix}-${String(index + 1).padStart(6, '0')}`,
      name: `${head}${pick(COMPANY_TAILS)}`,
      contact: `${pick(COMPANY_HEADS)} ${pick(GIVEN)}`,
      prefecture: pick(PREFECTURES),
      rank: pick(RANKS),
      creditLimit: (1 + Math.floor(random() * 100)) * 100_000,
      sales: Math.floor(random() * 50_000_000),
      lastDealAt: `2026-${String(1 + Math.floor(random() * 12)).padStart(2, '0')}-${String(1 + Math.floor(random() * 28)).padStart(2, '0')}`,
      memo: pick(MEMOS),
    }
  })
}
