export type Supplier = { id: number; name: string }
export type Item = {
  id: string
  code: string
  name: string
  category: string
  shelf: string
  bookQty: number
  counted: number | null
  checked: boolean
  checkedAt: string | null
  staff: string | null
  tags: string[]
  note: string
  supplier: Supplier
}
export const CATEGORIES = ['ねじ', '電材', '塗料', '工具', '梱包材'] as const
export const STAFF = Array.from({ length: 60 }, (_, i) => {
  const fam = ['佐藤', '鈴木', '高橋', '田中', '伊藤', '渡辺', '山本', '中村', '小林', '加藤'][i % 10]
  const giv = ['健', '美咲', '翔', '陽子', '大輔', '直美'][Math.floor(i / 10)]
  return { value: `S${String(i + 1).padStart(3, '0')}`, label: `${fam} ${giv}`, description: `社員番号 ${i + 1}` }
})
export const TAGS = ['要補充', '破損あり', '棚移動', '期限注意', '返品待ち', '廃番'].map((t) => ({ value: t, label: t }))
const WORDS = ['六角ボルト', '平ワッシャー', 'ケーブル 2sq', '水性ペイント 白', 'ラチェットレンチ', '段ボール 80 サイズ', '結束バンド', 'コンセント', 'さび止め', 'プライヤー']
export function makeRows(n: number): Item[] {
  return Array.from({ length: n }, (_, i) => {
    const done = i % 9 === 4
    return {
      id: `K${String(i + 1).padStart(6, '0')}`,
      code: `P-${String(1000 + i)}`,
      name: `${WORDS[i % 10]} M${(i % 12) + 3}`,
      category: CATEGORIES[i % 5]!,
      shelf: `${'ABCDEF'[i % 6]}-${String((i % 30) + 1).padStart(2, '0')}`,
      bookQty: ((i * 37) % 400) + 1,
      counted: done ? ((i * 37) % 400) + 1 - (i % 3) : null,
      checked: done,
      checkedAt: done ? '2026-12-20' : null,
      staff: i % 4 === 0 ? STAFF[i % 60]!.value : null,
      tags: i % 7 === 0 ? ['要補充', '棚移動'] : [],
      note: i % 11 === 0 ? '奥の段。\n脚立が要る' : '',
      supplier: { id: (i % 8) + 1, name: `${['東亜', '北浜', '南海', '西岡', '中央', '丸一', '大洋', '新栄'][i % 8]}商事` },
    }
  })
}