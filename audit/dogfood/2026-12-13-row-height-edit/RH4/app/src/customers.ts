// 顧客のデータと、両方の表で使う列定義・行の検査。
import type { GridColumn, GridRowValidationResult } from '@ishibashi0112/spreadsheet-grid'
import { numberFormatter } from '@ishibashi0112/spreadsheet-grid'

export type Rank = 'S' | 'A' | 'B' | 'C'

export type Customer = {
  id: number
  code: string
  name: string
  kana: string
  prefecture: string
  rank: Rank
  creditLimit: number
  balance: number
  email: string
  owner: string
  contractDate: string
  note: string
}

export const PREFECTURES = ['北海道', '宮城県', '東京都', '神奈川県', '埼玉県', '千葉県', '愛知県', '大阪府', '京都府', '兵庫県', '広島県', '福岡県', '沖縄県']
export const RANKS: Rank[] = ['S', 'A', 'B', 'C']
export const OWNERS = ['佐藤 花子', '鈴木 一郎', '高橋 美咲', '田中 健太', '伊藤 由美', '渡辺 翔']

const SURNAMES = [
  ['山田', 'ヤマダ'], ['鈴木', 'スズキ'], ['佐藤', 'サトウ'], ['田中', 'タナカ'], ['高橋', 'タカハシ'], ['伊藤', 'イトウ'],
  ['渡辺', 'ワタナベ'], ['中村', 'ナカムラ'], ['小林', 'コバヤシ'], ['加藤', 'カトウ'], ['吉田', 'ヨシダ'], ['松本', 'マツモト'],
]
const BUSINESS = [
  ['商事', 'ショウジ'], ['物産', 'ブッサン'], ['工業', 'コウギョウ'], ['電機', 'デンキ'], ['製作所', 'セイサクショ'], ['商店', 'ショウテン'],
  ['興業', 'コウギョウ'], ['流通', 'リュウツウ'], ['食品', 'ショクヒン'], ['建設', 'ケンセツ'],
]
const NOTES = [
  '',
  '月末締め翌月末払い',
  '請求書は郵送のみ。担当者の異動があったので、次回訪問時に新しい窓口の方へ挨拶すること。',
  '年末は休業。',
  '与信の見直しを検討中。過去 6 か月で支払いの遅れが 2 回あり、経理部から注意を受けている。次の取引の前に必ず上長に確認する。前回の打ち合わせでは、来期の発注量を 2 割増やしたいとの話があった。',
  '大口顧客',
]

function createRandom(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function generateCustomers(count: number, seed = 20261213): Customer[] {
  const random = createRandom(seed)
  const pick = <T,>(values: readonly T[]): T => values[Math.floor(random() * values.length)]
  return Array.from({ length: count }, (_, index) => {
    const [surname, surnameKana] = pick(SURNAMES)
    const [business, businessKana] = pick(BUSINESS)
    const rank = pick(RANKS)
    const creditLimit = rank === 'S' ? (10 + Math.floor(random() * 90)) * 100_000 : (1 + Math.floor(random() * 50)) * 10_000
    // 997 件に 1 件は「前から直すところのある行」(残高が与信を超えている)
    const balance = index % 997 === 996 ? creditLimit + 50_000 : Math.floor(random() * creditLimit)
    return {
      id: index + 1,
      code: `C${String(index + 1).padStart(6, '0')}`,
      name: `株式会社${surname}${business}`,
      kana: `カブシキガイシャ${surnameKana}${businessKana}`,
      prefecture: pick(PREFECTURES),
      rank,
      creditLimit,
      balance,
      email: `info${index + 1}@${['example.jp', 'example.co.jp', 'example.com'][index % 3]}`,
      owner: pick(OWNERS),
      contractDate: `20${String(15 + Math.floor(random() * 11)).padStart(2, '0')}-${String(1 + Math.floor(random() * 12)).padStart(2, '0')}-${String(1 + Math.floor(random() * 28)).padStart(2, '0')}`,
      note: pick(NOTES),
    }
  })
}

const toOptions = (values: readonly string[]) => values.map((value) => ({ value, label: value }))

// 行の検査: 欄のエラーは「列のキー → 文」、行の全体のエラーは文字
export function validateCustomer(row: Customer): GridRowValidationResult {
  const errors: Record<string, string> = {}
  if (!row.name || !String(row.name).trim()) errors.name = '顧客名は必須です'
  if (row.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(row.email)) errors.email = 'メールアドレスの形式が正しくありません'
  if (row.rank === 'S' && Number(row.creditLimit ?? 0) < 1_000_000) errors.creditLimit = 'ランク S は与信限度額 100 万円以上が必要です'
  if (Object.keys(errors).length > 0) return errors
  if (Number(row.balance ?? 0) > Number(row.creditLimit ?? 0)) return '売掛残高が与信限度額を超えています'
  return undefined
}

export function createColumns(opts: { wrapNote?: boolean; filters?: boolean } = {}): GridColumn<Customer>[] {
  const filters = opts.filters ?? true
  return [
    { key: 'code', title: '顧客コード', width: 110, pinned: 'left', readOnly: true, filterType: filters ? 'text' : undefined },
    { key: 'name', title: '顧客名', width: 200, filterType: filters ? 'text' : undefined },
    { key: 'kana', title: 'フリガナ', width: 220, filterType: filters ? 'text' : undefined },
    {
      key: 'prefecture',
      title: '都道府県',
      width: 100,
      editor: { type: 'select', options: toOptions(PREFECTURES) },
      filterType: filters ? 'set' : undefined,
      filterOptions: toOptions(PREFECTURES),
    },
    {
      key: 'rank',
      title: 'ランク',
      width: 80,
      align: 'center',
      editor: { type: 'select', options: toOptions(RANKS) },
      filterType: filters ? 'set' : undefined,
      filterOptions: toOptions(RANKS),
    },
    {
      key: 'creditLimit',
      title: '与信限度額',
      width: 130,
      align: 'right',
      editor: { type: 'number', min: 0, step: 10000 },
      valueFormatter: numberFormatter(),
      validationMode: 'reject',
      validate: ({ value }) => (typeof value === 'number' && value > 100_000_000 ? '与信限度額は 1 億円までです' : true),
      filterType: filters ? 'number' : undefined,
    },
    {
      key: 'balance',
      title: '売掛残高',
      width: 120,
      align: 'right',
      editor: { type: 'number', min: 0 },
      valueFormatter: numberFormatter(),
      filterType: filters ? 'number' : undefined,
    },
    { key: 'email', title: 'メール', width: 200, filterType: filters ? 'text' : undefined },
    {
      key: 'owner',
      title: '担当者',
      width: 110,
      editor: { type: 'select', options: toOptions(OWNERS) },
      filterType: filters ? 'set' : undefined,
      filterOptions: toOptions(OWNERS),
    },
    { key: 'contractDate', title: '契約日', width: 120, editor: { type: 'date' }, filterType: filters ? 'dateSet' : undefined },
    { key: 'note', title: '備考', width: 260, wrapText: opts.wrapNote, editor: { type: 'text', multiline: true }, filterType: filters ? 'text' : undefined },
  ]
}
