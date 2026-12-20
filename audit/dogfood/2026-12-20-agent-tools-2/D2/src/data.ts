// 部品表(BOM)のデータ。4 段(製品 → ユニット → 部品組 → 部品)で約 500 行。
export type Part = {
  partNo: string // 品番(行のキー)。親は品番の最後の段を外したもの
  parent: string | null
  name: string
  qty: number // 親 1 つあたりの数
  unitCost: number // 単価(円)
  supplier: string
  leadTime: number // 調達日数
  secret: number | null // 社内の仕入れ原価(AI に見せない)
}

export const SUPPLIERS = ['山田製作所', '東洋部品', '北辰工業', '三和精機', '日本精工所'] as const

const PRODUCTS = ['電動台車', '搬送ロボット', '自動倉庫', '昇降機', '検査装置']
const UNITS = ['フレーム', '駆動部', '制御盤', '外装']
const ASSEMBLIES = ['モーター組', 'ギア組', 'ブラケット組', '配線組', 'センサー組']
const PARTS = ['ボルト M6', 'ナット M6', 'ベアリング', 'シャフト']

// 決まった値を返す小さな乱数(画面と道具の結果を比べやすいように)
const seeded = (seed: number) => {
  let s = seed
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648
    return s / 2147483648
  }
}

export function createBom(): Part[] {
  const rand = seeded(42)
  const rows: Part[] = []
  let n = 0
  const make = (partNo: string, parent: string | null, name: string, level: number): Part => {
    n += 1
    const unitCost = Math.round((level === 3 ? 20 + rand() * 480 : 2000 + rand() * 50000) / 10) * 10
    return {
      partNo,
      parent,
      name,
      qty: level === 0 ? 1 : 1 + Math.floor(rand() * (level === 3 ? 12 : 4)),
      unitCost,
      supplier: SUPPLIERS[Math.floor(rand() * SUPPLIERS.length)]!,
      leadTime: 3 + Math.floor(rand() * 40),
      // 見せない列の値は、道具の結果に紛れたら見つけられるように 7 桁の目立つ数にする
      secret: 7_000_000 + n * 13,
    }
  }
  PRODUCTS.forEach((product, i) => {
    const p0 = `P${i + 1}`
    rows.push(make(p0, null, product, 0))
    UNITS.forEach((unit, j) => {
      const p1 = `${p0}-${j + 1}`
      rows.push(make(p1, p0, `${unit}(${product})`, 1))
      ASSEMBLIES.forEach((asm, k) => {
        const p2 = `${p1}-${k + 1}`
        rows.push(make(p2, p1, asm, 2))
        PARTS.forEach((part, l) => {
          rows.push(make(`${p2}-${l + 1}`, p2, part, 3))
        })
      })
    })
  })
  return rows
}

let added = 0
export const createChildPart = (parent: string): Part => {
  added += 1
  return {
    partNo: `${parent}-N${added}`,
    parent,
    name: `追加部品 ${added}`,
    qty: 1,
    unitCost: 100,
    supplier: SUPPLIERS[0],
    leadTime: 7,
    secret: null,
  }
}