// 擬似データ(シード付きの乱数で、毎回同じ行を作る)
export type Part = {
  id: number
  code: string
  name: string
  category: string
  qty: number | null
  price: number | null
  arrivedAt: string | null
  done: boolean
  memo: string
  status: string
  kind?: 'label'
}

export const CATEGORIES = ['ねじ', 'ばね', '軸受', '配線', '樹脂部品', '板金'] as const
export const STATUSES = ['手配中', '入荷済', '検査待ち', '出庫済'] as const
const NAMES = ['六角ボルト', '座金', '圧縮ばね', '玉軸受', 'ケーブル束', 'カバー', 'ブラケット', 'ナット', 'スペーサー', '端子台']
const MEMOS = [
  '',
  '検査で寸法を確認すること',
  '取引先の山田さんへ納期を確認済み。次回は 2 週間前に発注する。',
  '在庫が少ない',
  '仕様変更の可能性あり(設計の佐藤さんに確認中)。旧品番の残りを先に使う。混在させないよう棚を分けて保管する。',
]

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function createParts(count: number, seed = 1): Part[] {
  const rand = mulberry32(seed)
  const rows: Part[] = new Array(count)
  for (let i = 0; i < count; i++) {
    const day = 1 + Math.floor(rand() * 28)
    const month = 1 + Math.floor(rand() * 12)
    rows[i] = {
      id: i + 1,
      code: `P-${String(i + 1).padStart(6, '0')}`,
      name: NAMES[Math.floor(rand() * NAMES.length)] + (i % 7 === 0 ? ' M8' : ''),
      category: CATEGORIES[Math.floor(rand() * CATEGORIES.length)],
      qty: i % 23 === 5 ? null : Math.floor(rand() * 500),
      price: Math.round(rand() * 5000) / 10,
      arrivedAt: i % 31 === 7 ? null : `2026-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      done: rand() < 0.3,
      memo: MEMOS[Math.floor(rand() * MEMOS.length)],
      status: STATUSES[Math.floor(rand() * STATUSES.length)],
    }
  }
  return rows
}

// ラベル行(工程の見出し)を混ぜた行
export function createWithLabels(count: number, every = 25): Part[] {
  const parts = createParts(count)
  const out: Part[] = []
  let section = 0
  for (let i = 0; i < parts.length; i++) {
    if (i % every === 0) {
      section++
      out.push({
        id: -section,
        code: '',
        name: `工程 ${section}(${CATEGORIES[section % CATEGORIES.length]})`,
        category: '',
        qty: null,
        price: null,
        arrivedAt: null,
        done: false,
        memo: '',
        status: '',
        kind: 'label',
      })
    }
    out.push(parts[i])
  }
  return out
}
