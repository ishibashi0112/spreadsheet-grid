// 発注の明細のデータ(決まった乱数で 200 行)。
export type PoLine = {
  id: string
  supplier: string
  item: string
  category: string
  qty: number | null
  unitPrice: number | null
  dueDate: string
  status: string
  remark: string
  internalCost: number | null
}

export const CATEGORIES = [
  { value: 'stationery', label: '文具' },
  { value: 'fixture', label: '備品' },
  { value: 'consumable', label: '消耗品' },
  { value: 'it', label: 'IT機器' },
] as const

export const STATUSES = [
  { value: 'draft', label: '下書き' },
  { value: 'ordered', label: '発注済み' },
  { value: 'received', label: '入荷済み' },
] as const

const SUPPLIERS = ['青葉商事', '桜井物産', '北斗工業', '南海フーズ', '東和電機', '西川製作所', 'みなと運輸', 'ひかり薬品']

const ITEMS: { name: string; category: string; price: number }[] = [
  { name: 'ボールペン(黒)', category: 'stationery', price: 120 },
  { name: 'コピー用紙 A4', category: 'consumable', price: 680 },
  { name: 'ノート B5', category: 'stationery', price: 150 },
  { name: '事務机', category: 'fixture', price: 24800 },
  { name: 'オフィスチェア', category: 'fixture', price: 18900 },
  { name: 'トナー(黒)', category: 'consumable', price: 7800 },
  { name: 'モニター 27 型', category: 'it', price: 32000 },
  { name: 'キーボード', category: 'it', price: 5400 },
  { name: 'マウス', category: 'it', price: 2980 },
  { name: '付箋', category: 'stationery', price: 210 },
]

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

const pad = (n: number, w = 2) => String(n).padStart(w, '0')

export const lineId = (n: number) => `PO-${pad(n, 4)}`

export const createLines = (count: number): PoLine[] => {
  const random = createRandom(20261220)
  const rows: PoLine[] = []
  for (let i = 0; i < count; i++) {
    const item = pick(random, ITEMS)
    const month = 1 + Math.floor(random() * 3)
    const day = 1 + Math.floor(random() * 28)
    const qty = 1 + Math.floor(random() * 40)
    // 社内原価は 3 行に 1 行だけ空(AI に見せない列。値のある行は AI が消せない)
    const internalCost = i % 3 === 0 ? null : Math.round(item.price * (0.55 + random() * 0.3))
    rows.push({
      id: lineId(i + 1),
      supplier: pick(random, SUPPLIERS),
      item: item.name,
      category: item.category,
      qty,
      unitPrice: item.price,
      dueDate: `2027-${pad(month)}-${pad(day)}`,
      status: pick(random, STATUSES).value,
      remark: '',
      internalCost,
    })
  }
  return rows
}