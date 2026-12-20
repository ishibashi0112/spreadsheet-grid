// 受注の表のデータ(決まった乱数で 2,000 行)。
export type Order = {
  orderNo: number
  customer: string
  region: string
  product: string
  qty: number
  unitPrice: number
  orderDate: string
  status: string
  secret: number
}

export const REGIONS = ['東京', '大阪', '名古屋', '福岡', '札幌', '仙台'] as const

export const STATUSES = [
  { value: 'new', label: '新規' },
  { value: 'confirmed', label: '確定' },
  { value: 'shipped', label: '出荷済み' },
  { value: 'cancelled', label: 'キャンセル' },
] as const

const CUSTOMERS = [
  '青葉商事',
  '桜井物産',
  '北斗工業',
  '南海フーズ',
  '東和電機',
  '西川製作所',
  '山吹ストア',
  '朝日サプライ',
  'みなと運輸',
  '千代田設計',
  'ひかり薬品',
  '大和テック',
]

const PRODUCTS = [
  'ボールペン(黒)',
  'コピー用紙 A4',
  'ノート B5',
  'ファイル 10 冊',
  'ホッチキス',
  '電卓',
  'USB メモリ 64GB',
  'モニター 27 型',
  'キーボード',
  'マウス',
]

const PRICES: Record<string, number> = {
  'ボールペン(黒)': 120,
  'コピー用紙 A4': 680,
  'ノート B5': 150,
  'ファイル 10 冊': 980,
  ホッチキス: 850,
  電卓: 2400,
  'USB メモリ 64GB': 1800,
  'モニター 27 型': 32000,
  キーボード: 5400,
  マウス: 2980,
}

// mulberry32(同じ行をいつも作る)
const createRandom = (seed: number) => {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const pick = <V,>(random: () => number, list: readonly V[]): V => list[Math.floor(random() * list.length)] as V

const pad = (n: number) => String(n).padStart(2, '0')

export const createOrders = (count: number): Order[] => {
  const random = createRandom(20261220)
  const rows: Order[] = []
  for (let i = 0; i < count; i++) {
    const product = pick(random, PRODUCTS)
    const month = 1 + Math.floor(random() * 12)
    const day = 1 + Math.floor(random() * 28)
    rows.push({
      orderNo: 100001 + i,
      customer: pick(random, CUSTOMERS),
      region: pick(random, REGIONS),
      product,
      qty: 1 + Math.floor(random() * 30),
      unitPrice: PRICES[product] ?? 1000,
      orderDate: `2026-${pad(month)}-${pad(day)}`,
      status: pick(random, STATUSES).value,
      secret: Math.round(random() * 400) / 10,
    })
  }
  return rows
}