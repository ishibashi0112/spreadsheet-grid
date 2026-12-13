// 設備の点検記録のデータ(乱数の種を固定)
export type Result = '良' | '要注意' | '不良'

export type Inspection = {
  id: number
  code: string
  name: string
  location: string
  date: string
  result: Result
  value: number | null
  inspector: string
  note: string
}

export const LOCATIONS = ['第1工場', '第2工場', '倉庫A', '倉庫B', '事務棟', '屋上'] as const
export const RESULTS: readonly Result[] = ['良', '要注意', '不良']
const EQUIPMENT = ['コンプレッサー', 'ボイラー', '冷却塔', '受変電設備', '空調機', '非常用発電機', 'フォークリフト', '消火ポンプ', 'エレベーター', 'ベルトコンベア']
const INSPECTORS = ['佐藤 一郎', '鈴木 花子', '高橋 健', '田中 美咲', '伊藤 誠', '渡辺 優子', '山本 翔太', '中村 さくら']
const NOTES_OK = ['', '', '', '', '異常なし。', '清掃済み。', 'フィルターを交換した。']
const NOTES_WARN = [
  '振動がやや大きい。次回の点検で再確認する。',
  'ベアリングから小さな異音。グリスを補充したが、来月もう一度聞く。',
  '配管の継ぎ目に軽いにじみ。テープで仮止めし、部品を手配済み。',
]
const NOTES_BAD = [
  '運転中に過電流で停止。モーターの巻線の焼損の疑い。メーカーへ修理を依頼し、代わりの機械を手配した。復旧の見込みは来週の水曜日。',
  '圧力が規定値を大きく下回る。安全弁の不良。使用を止め、立入禁止の札を掛けた。',
  'ベルトの亀裂が進んでいる。交換するまで速度を落として運転する。',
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
const pick = <T,>(random: () => number, values: readonly T[]): T => values[Math.floor(random() * values.length)]

export function createInspection(id: number, random: () => number): Inspection {
  const r = random()
  const result: Result = r < 0.08 ? '不良' : r < 0.25 ? '要注意' : '良'
  const month = 1 + Math.floor(random() * 11)
  const day = 1 + Math.floor(random() * 28)
  const note = result === '不良' ? pick(random, NOTES_BAD) : result === '要注意' ? pick(random, NOTES_WARN) : pick(random, NOTES_OK)
  return {
    id,
    code: `EQ-${String(id).padStart(5, '0')}`,
    name: `${pick(random, EQUIPMENT)} ${1 + Math.floor(random() * 12)}号機`,
    location: pick(random, LOCATIONS),
    date: `2026-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    result,
    value: Math.round(random() * 1000) / 10,
    inspector: pick(random, INSPECTORS),
    note,
  }
}

export function createInspections(count: number): Inspection[] {
  const random = createRandom(20261213)
  return Array.from({ length: count }, (_, i) => createInspection(i + 1, random))
}
