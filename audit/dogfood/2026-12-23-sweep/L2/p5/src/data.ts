// 在庫と発注の擬似データ(乱数は種で固定して毎回同じにする)
export const WAREHOUSES = ['東京第一', '東京第二', '大阪', '名古屋', '福岡'] as const
export const STATUSES = ['通常', '要発注', '発注済', '廃番'] as const
export const SUPPLIERS = ['山田商事', '佐藤工業', '鈴木製作所', '高橋物産', '田中化学', '伊藤電機', '渡辺紙工', '中村金属'] as const
export const TAGS = ['季節品', '危険物', '冷蔵', '大型', 'セット品', '輸入'] as const
export const MONTHS = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'] as const

export type MonthKey = `m${(typeof MONTHS)[number]}`

export type StockRow = {
  id: string
  parentId: string | null
  code: string
  name: string
  warehouse: string
  location: string
  qty: number | null
  reorderPoint: number | null
  unitPrice: number | null
  supplier: string
  leadDays: number | null
  status: string
  tags: string[]
  lastCounted: string
} & Record<MonthKey, number | null>

let seed = 20261217
export function rand() {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff
  return seed / 0x7fffffff
}
export function resetSeed(s = 20261217) {
  seed = s
}
const pick = <T,>(arr: readonly T[]) => arr[Math.floor(rand() * arr.length)]!

const CATS: [string, string[]][] = [
  ['文具', ['筆記具', 'ノート', 'ファイル']],
  ['事務機器', ['プリンタ消耗品', 'シュレッダー', '電卓']],
  ['日用品', ['洗剤', 'ペーパー類', 'ゴミ袋']],
  ['飲料', ['水', 'お茶', 'コーヒー']],
  ['電材', ['ケーブル', '電池', '照明']],
  ['工具', ['ドライバー', 'ペンチ', '計測']],
]

const ITEM_WORDS = ['スタンダード', 'プロ', 'エコ', 'ミニ', 'ワイド', 'ハイグレード', '業務用', 'お徳用']

function emptyMonths(): Record<MonthKey, number | null> {
  const out = {} as Record<MonthKey, number | null>
  for (const m of MONTHS) out[`m${m}`] = null
  return out
}

export function createStockRows(itemsPerLeaf = 40): StockRow[] {
  resetSeed()
  const rows: StockRow[] = []
  let n = 0
  CATS.forEach(([cat, subs], ci) => {
    const catId = `C${ci + 1}`
    rows.push(parent(catId, null, cat))
    subs.forEach((sub, si) => {
      const subId = `${catId}-${si + 1}`
      rows.push(parent(subId, catId, sub))
      for (let i = 0; i < itemsPerLeaf; i++) {
        n++
        const months = {} as Record<MonthKey, number | null>
        for (const m of MONTHS) months[`m${m}`] = Math.floor(rand() * 200)
        const qty = Math.floor(rand() * 500)
        const reorder = Math.floor(rand() * 100)
        rows.push({
          id: `I${String(n).padStart(5, '0')}`,
          parentId: subId,
          code: `SKU-${String(ci + 1)}${si + 1}-${String(i + 1).padStart(3, '0')}`,
          name: `${sub} ${pick(ITEM_WORDS)} ${i + 1}`,
          warehouse: pick(WAREHOUSES),
          location: `${String.fromCharCode(65 + Math.floor(rand() * 6))}-${Math.floor(rand() * 20) + 1}-${Math.floor(rand() * 5) + 1}`,
          qty,
          reorderPoint: reorder,
          unitPrice: Math.round(rand() * 5000) + 50,
          supplier: pick(SUPPLIERS),
          leadDays: Math.floor(rand() * 30) + 1,
          status: qty < reorder ? '要発注' : pick(['通常', '通常', '通常', '発注済', '廃番']),
          tags: TAGS.filter(() => rand() < 0.2),
          lastCounted: `2026-${String(Math.floor(rand() * 11) + 1).padStart(2, '0')}-${String(Math.floor(rand() * 28) + 1).padStart(2, '0')}`,
          ...months,
        })
      }
    })
  })
  return rows

  function parent(id: string, parentId: string | null, name: string): StockRow {
    return {
      id,
      parentId,
      code: '',
      name,
      warehouse: '',
      location: '',
      qty: null,
      reorderPoint: null,
      unitPrice: null,
      supplier: '',
      leadDays: null,
      status: '',
      tags: [],
      lastCounted: '',
      ...emptyMonths(),
    }
  }
}

// 発注明細
export type OrderLine = {
  id: number
  orderNo: string
  supplier: string
  orderedAt: string
  itemCode: string
  itemName: string
  qty: number
  unitPrice: number
  dueDate: string
  status: string
  memo: string
}

export const ORDER_STATUSES = ['下書き', '発注済', '一部入荷', '入荷済', '取消'] as const

export function createOrderLines(orderCount = 400): OrderLine[] {
  resetSeed(42)
  const lines: OrderLine[] = []
  let id = 1
  for (let o = 0; o < orderCount; o++) {
    const supplier = pick(SUPPLIERS)
    const orderNo = `PO-2026-${String(o + 1).padStart(4, '0')}`
    const orderedAt = `2026-${String(Math.floor(o / 40) + 1).padStart(2, '0')}-${String((o % 28) + 1).padStart(2, '0')}`
    const lineCount = 1 + Math.floor(rand() * 5)
    for (let l = 0; l < lineCount; l++) {
      lines.push({
        id: id++,
        orderNo,
        supplier,
        orderedAt,
        itemCode: `SKU-${Math.floor(rand() * 60) + 11}-${String(Math.floor(rand() * 40) + 1).padStart(3, '0')}`,
        itemName: `${pick(['ボールペン', 'コピー用紙', '洗剤', '電池', 'ケーブル', 'お茶', 'ノート', 'ドライバー'])} ${pick(ITEM_WORDS)}`,
        qty: (Math.floor(rand() * 20) + 1) * 10,
        unitPrice: Math.round(rand() * 3000) + 30,
        dueDate: `2026-${String(Math.floor(o / 40) + 2).padStart(2, '0')}-${String(((o * 3) % 28) + 1).padStart(2, '0')}`,
        status: pick(ORDER_STATUSES),
        memo: '',
      })
    }
  }
  return lines
}

// 入荷予定(サーバーから読む)
export type Arrival = {
  id: number
  poNo: string
  supplier: string
  itemName: string
  expected: number
  received: number | null
  arrivalDate: string
  warehouse: string
  inspected: boolean
}

export function createArrivals(count = 600): Arrival[] {
  resetSeed(7)
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    poNo: `PO-2026-${String(Math.floor(rand() * 400) + 1).padStart(4, '0')}`,
    supplier: pick(SUPPLIERS),
    itemName: `${pick(['ボールペン', 'コピー用紙', '洗剤', '電池', 'ケーブル', 'お茶'])} ${pick(ITEM_WORDS)}`,
    expected: (Math.floor(rand() * 20) + 1) * 5,
    received: rand() < 0.3 ? null : (Math.floor(rand() * 20) + 1) * 5,
    arrivalDate: `2026-12-${String(Math.floor(rand() * 28) + 1).padStart(2, '0')}`,
    warehouse: pick(WAREHOUSES),
    inspected: rand() < 0.5,
  }))
}
