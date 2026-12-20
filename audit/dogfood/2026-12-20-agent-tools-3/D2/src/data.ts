// 部品の在庫のデータ。約 150 行。ツリーの形(?tree=1)のときだけ parent を使う。
export type Part = {
  id: string // 行のキー(P-0001 の形)
  parent: string | null // ツリーの親(?tree=1 のときだけ使う。10 行ごとに親を 1 つ)
  code: string // 品番
  name: string
  category: string // 分類(選択の列。?group=1 で行のグループにまとめる)
  qty: number | null // 在庫数
  unitPrice: number | null // 単価(円)
  location: string // 棚
  supplier: string // 仕入先(選択の列)
  cost: number | null // 仕入れ原価(社外秘。AI に見せない)
}

export const CATEGORIES = ['ボルト', 'ナット', 'ベアリング', 'モーター', 'センサー', 'ケーブル'] as const
export const SUPPLIERS = ['山田製作所', '東洋部品', '北辰工業', '三和精機'] as const

// 決まった値を返す小さな乱数(画面と道具の結果を比べやすいように)
const seeded = (seed: number) => {
  let s = seed
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648
    return s / 2147483648
  }
}

const pad = (n: number) => String(n).padStart(4, '0')

export function createParts(count = 150): Part[] {
  const rand = seeded(7)
  const rows: Part[] = []
  for (let i = 1; i <= count; i += 1) {
    const category = CATEGORIES[Math.floor(rand() * CATEGORIES.length)]!
    // ツリーの形: 1, 11, 21… 行目を親にし、続く 9 行をその子にする
    const parentIndex = i - ((i - 1) % 10)
    rows.push({
      id: `P-${pad(i)}`,
      parent: parentIndex === i ? null : `P-${pad(parentIndex)}`,
      code: `${category.slice(0, 1)}${pad(1000 + i * 7)}`,
      name: `${category} ${i} 号`,
      category,
      qty: Math.floor(rand() * 500),
      unitPrice: Math.round(rand() * 5000) * 10,
      location: `${String.fromCharCode(65 + (i % 6))}-${(i % 12) + 1}`,
      supplier: SUPPLIERS[Math.floor(rand() * SUPPLIERS.length)]!,
      // 見せない列の値は、道具の結果に紛れたら見つけられるように 7 桁の目立つ数にする。
      // 3 の倍数の行は空(AI の delete_rows で消せる行。値のある行は 'hiddenColumns' で消さないはず)
      cost: i % 3 === 0 ? null : 7_000_000 + i * 13,
    })
  }
  return rows
}

// 新しい行を作る(グリッドの createRow)。呼ばれた回数を数えて、dryRun で呼ばれたかを見る。
let created = 0
export const createdCount = () => created
export const createPart = (): Part => {
  created += 1
  return {
    id: `N-${pad(created)}`,
    parent: null,
    code: '',
    name: '',
    category: 'ボルト',
    qty: 0,
    unitPrice: null,
    location: '',
    supplier: SUPPLIERS[0],
    cost: null,
  }
}