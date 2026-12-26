export type Shift = {
  id: number
  team: string
  name: string
  note: string
} & { [day: `d${number}`]: string }

export const KINDS = ['早番', '遅番', '休み'] as const
export const DAYS = Array.from({ length: 31 }, (_, i) => i + 1)
const SEI = ['佐藤', '鈴木', '高橋', '田中', '伊藤', '渡辺', '山本', '中村', '小林', '加藤']
const MEI = ['葵', '蓮', '陽菜', '湊']
const TEAMS = ['ホール', 'キッチン', 'レジ', '仕込み']

export function createShifts(count = 40): Shift[] {
  return Array.from({ length: count }, (_, i) => {
    const row: Shift = {
      id: i + 1,
      team: TEAMS[Math.floor((i * TEAMS.length) / count)] ?? 'ホール',
      name: `${SEI[i % 10]} ${MEI[Math.floor(i / 10) % 4]}`,
      note: i % 7 === 0 ? '10:00-15:00' : '',
    }
    for (const d of DAYS) row[`d${d}`] = KINDS[(i * 2 + d) % 3]
    return row
  })
}

export type SaleLine = { id: number; item: string; qty: number; price: number }
export type Sale = {
  id: number
  store: string
  dept: string
  staff: string
  qty: number
  amount: number
  lines: SaleLine[]
}
export const STORES = ['新宿店', '渋谷店', '横浜店', '大宮店', '千葉店']
export const DEPTS = ['惣菜', 'ベーカリー', '飲料', '日用品']
const ITEMS = ['おにぎり', 'から揚げ', '食パン', 'お茶', '洗剤', '牛乳']

export function createSales(count = 10_000, seed = 0): Sale[] {
  return Array.from({ length: count }, (_, i) => {
    const lines = Array.from({ length: (i % 4) + 2 }, (_, j) => ({
      id: j + 1,
      item: ITEMS[(i + j) % ITEMS.length] ?? '',
      qty: ((i * 3 + j * 5 + seed) % 9) + 1,
      price: ((i + j * 7) % 20) * 50 + 100,
    }))
    return {
      id: i + 1,
      store: STORES[i % STORES.length] ?? '',
      dept: DEPTS[Math.floor(i / 5) % DEPTS.length] ?? '',
      staff: `${SEI[i % 10]} ${MEI[Math.floor(i / 10) % 4]}`,
      qty: lines.reduce((s, l) => s + l.qty, 0),
      amount: lines.reduce((s, l) => s + l.qty * l.price, 0),
      lines,
    }
  })
}
