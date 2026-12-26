export type Stock = {
  id: string
  code: string
  name: string
  shelf: string
  stock: number
  counted: number | null
  checked: boolean
  date: string | null
  memo: string
}

export const SHELVES = ['A-01', 'A-02', 'A-03', 'B-01', 'B-02', 'C-01', 'C-02'] as const

const NAMES = ['六角ボルト M8', 'ワッシャー 8mm', '梱包テープ 透明', '軍手 Lサイズ', 'カッター替刃', '単三電池 4本', 'ストレッチフィルム', '安全靴 26.0cm', 'パレット用ラベル', '養生シート']
const MEMOS = ['', '', '', '箱つぶれあり。次回の入荷で返品するので数に入れない', '', '棚の奥に 1 箱', '']

export function makeRows(count: number, prefix = 'P'): Stock[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `${prefix}${i + 1}`,
    code: `${prefix}-${String(i + 1).padStart(4, '0')}`,
    name: `${NAMES[i % NAMES.length]}${i >= NAMES.length ? ` (${Math.floor(i / NAMES.length) + 1})` : ''}`,
    shelf: SHELVES[i % SHELVES.length]!,
    stock: ((i * 37) % 90) + 10,
    counted: null,
    checked: false,
    date: null,
    memo: MEMOS[i % MEMOS.length]!,
  }))
}

let seq = 0
export const createStock = (): Stock => {
  seq += 1
  return { id: `new-${seq}`, code: `NEW-${seq}`, name: '', shelf: 'A-01', stock: 0, counted: null, checked: false, date: null, memo: '' }
}
