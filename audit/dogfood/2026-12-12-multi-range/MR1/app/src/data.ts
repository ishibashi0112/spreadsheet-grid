// 経費の精算データ(生成)
export type Expense = {
  id: string // 申請番号
  applicant: string
  dept: string
  date: string // YYYY-MM-DD
  account: string
  amount: number | null
  taxType: string
  approved: boolean
  note: string
}

export const DEPTS = ['営業部', '開発部', '総務部', '経理部', '人事部', 'マーケティング部'] as const
export const ACCOUNTS = ['旅費交通費', '会議費', '交際費', '消耗品費', '通信費', '図書研究費', '研修費'] as const
export const TAX_TYPES = [
  { value: 'T10', label: '課税 10%' },
  { value: 'T8', label: '軽減 8%' },
  { value: 'EX', label: '非課税' },
  { value: 'NA', label: '対象外' },
] as const

const FAMILY = ['佐藤', '鈴木', '高橋', '田中', '伊藤', '渡辺', '山本', '中村', '小林', '加藤', '吉田', '山田']
const GIVEN = ['太郎', '花子', '一郎', '美咲', '健太', '陽子', '翔', '彩', '大輔', '真由美']
const NOTES = ['', '', '', '客先訪問', '新幹線(東京-大阪)', '打合せ弁当', '書籍購入', 'タクシー代', '領収書なし', '社外研修']

// 再現できる乱数(シードつき)
function mulberry32(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function createExpenses(count: number, seed = 42): Expense[] {
  const rand = mulberry32(seed)
  const pick = <T,>(list: readonly T[]) => list[Math.floor(rand() * list.length)]!
  const rows: Expense[] = []
  for (let i = 0; i < count; i++) {
    const month = 1 + Math.floor(rand() * 12)
    const day = 1 + Math.floor(rand() * 28)
    rows.push({
      id: `EX-${String(i + 1).padStart(5, '0')}`,
      applicant: `${pick(FAMILY)} ${pick(GIVEN)}`,
      dept: pick(DEPTS),
      date: `2026-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      account: pick(ACCOUNTS),
      amount: Math.round(rand() * 50) * 100 + 100,
      taxType: pick(TAX_TYPES).value,
      approved: rand() < 0.3,
      note: pick(NOTES),
    })
  }
  return rows
}
