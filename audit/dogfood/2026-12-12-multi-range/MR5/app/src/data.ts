// シフトのデータ(乱数の種を固定)
export const STORES = ['渋谷店', '新宿店', '池袋店', '横浜店', '大宮店'] as const
export const SLOTS = ['早番', '中番', '遅番', '夜勤'] as const
export const MONTH_CODES = ['早', '中', '遅', '夜', '休'] as const

export type Shift = {
  id: string
  date: string
  store: string
  staff: string
  slot: string
  hours: number | null
  memo: string
}

const FAMILY = ['佐藤', '鈴木', '高橋', '田中', '伊藤', '渡辺', '山本', '中村', '小林', '加藤', '吉田', '山田', '佐々木', '山口', '松本']
const GIVEN = ['陽菜', '蓮', '結衣', '湊', '葵', '大和', '凛', '悠真', '美咲', '颯太', 'さくら', '翔']

function createRandom(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const pick = <T,>(r: () => number, v: readonly T[]): T => v[Math.floor(r() * v.length)]

export const STAFF: string[] = (() => {
  const r = createRandom(7)
  const set = new Set<string>()
  while (set.size < 60) set.add(`${pick(r, FAMILY)} ${pick(r, GIVEN)}`)
  return [...set]
})()

export function createShifts(count: number): Shift[] {
  const r = createRandom(20261212)
  const out: Shift[] = []
  for (let i = 0; i < count; i++) {
    const day = 1 + (i % 31)
    const slot = pick(r, SLOTS)
    out.push({
      id: `S${String(i + 1).padStart(5, '0')}`,
      date: `2026-12-${String(day).padStart(2, '0')}`,
      store: pick(r, STORES),
      staff: pick(r, STAFF),
      slot,
      hours: slot === '夜勤' ? 8 : 4 + Math.floor(r() * 5),
      memo: r() < 0.1 ? '研修' : r() < 0.05 ? '応援' : '',
    })
  }
  return out
}

let seq = 900000
export function newShift(): Shift {
  seq += 1
  return { id: `N${seq}`, date: '2026-12-31', store: '渋谷店', staff: '', slot: '早番', hours: null, memo: '' }
}

// 1 か月の表(担当 × 31 日)
export type MonthRow = { id: string; staff: string; store: string } & Record<`d${number}`, string>

export function createMonth(): MonthRow[] {
  const r = createRandom(31)
  return STAFF.map((staff, i) => {
    const row: Record<string, string> = { id: `M${i + 1}`, staff, store: pick(r, STORES) }
    for (let d = 1; d <= 31; d++) row[`d${d}`] = pick(r, MONTH_CODES)
    return row as MonthRow
  })
}
