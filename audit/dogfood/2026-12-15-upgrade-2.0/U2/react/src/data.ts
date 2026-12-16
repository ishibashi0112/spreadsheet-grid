// 設備の点検記録のデータ(乱数の種を固定)
export type Result = '良好' | '要注意' | '不良' | '未実施'

export type Inspection = {
  id: number
  equipNo: string
  equipName: string
  location: string
  inspectedAt: string
  result: Result
  measured: number | null
  note: string
  done: boolean
}

export const LOCATIONS = ['本社棟', '第1工場', '第2工場', '倉庫A', '倉庫B', '研究棟'] as const
export const RESULTS: readonly Result[] = ['良好', '要注意', '不良', '未実施']
const KINDS = ['ポンプ', 'コンプレッサー', '冷却塔', 'ボイラー', '受変電設備', 'エレベーター', '空調機', '消火設備', 'クレーン', '排水処理装置']
const NOTES = ['', '', '', '', '異音あり', '振動がやや大きい', '油漏れの跡', '配管に錆', 'ベルトの摩耗', 'フィルター交換が必要', '表示ランプ切れ', '問題なし']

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

export function createInspection(id: number): Inspection {
  const random = createRandom(id * 7919 + 13)
  const kind = pick(random, KINDS)
  const month = 1 + Math.floor(random() * 12)
  const day = 1 + Math.floor(random() * 28)
  const result = random() < 0.08 ? '未実施' : pick(random, ['良好', '良好', '良好', '要注意', '不良'] as const)
  const measured = result === '未実施' ? null : Math.round(random() * 1000) / 10
  return {
    id,
    equipNo: `EQ-${String(1 + Math.floor(id / 3)).padStart(5, '0')}`,
    equipName: `${kind} ${1 + Math.floor(random() * 20)}号機`,
    location: pick(random, LOCATIONS),
    inspectedAt: `2026-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    result,
    measured,
    note: pick(random, NOTES),
    done: result !== '未実施' && random() < 0.7,
  }
}

export const createInspections = (count: number) => Array.from({ length: count }, (_, i) => createInspection(i + 1))
