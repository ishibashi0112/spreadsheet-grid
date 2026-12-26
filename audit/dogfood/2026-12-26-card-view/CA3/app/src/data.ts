export type Owner = { id: number; name: string }
export type Inspection = {
  id: number
  name: string
  place: string
  status: string
  measure: number | null
  checkedAt: string | null
  nextDate: string | null
  nextTime: string | null
  staff: string[]
  abnormal: boolean
  note: string
  owner: Owner
}
export const PLACES = ['本館 1F 機械室', '本館 屋上', '別館 2F', '倉庫 B1', '工場 A 棟']
export const STATUSES = [
  { value: 'todo', label: '未点検' },
  { value: 'ok', label: '良好' },
  { value: 'watch', label: '要観察' },
  { value: 'repair', label: '要修理' },
]
export const STAFF = ['佐藤', '鈴木', '高橋', '田中', '伊藤', '渡辺', '山本', '中村', '小林', '加藤'].map((n, i) => ({ value: `u${i + 1}`, label: n }))
const NAMES = ['ポンプ', '送風機', '受変電盤', '冷却塔', 'ボイラー', '非常灯', '昇降機', '消火栓', '空調機', '圧縮機']
const pad = (n: number) => String(n).padStart(2, '0')
export function createInspections(n: number): Inspection[] {
  return Array.from({ length: n }, (_, i) => ({
    id: i + 1,
    name: `${NAMES[i % NAMES.length]} ${pad(Math.floor(i / NAMES.length) + 1)}号`,
    place: PLACES[i % PLACES.length]!,
    status: STATUSES[i % 4]!.value,
    measure: i % 7 === 0 ? null : Math.round((20 + ((i * 37) % 600) / 10) * 10) / 10,
    checkedAt: i % 5 === 0 ? null : `2026-12-${pad((i % 25) + 1)}T${pad(8 + (i % 9))}:${pad((i * 15) % 60)}`,
    nextDate: i % 6 === 0 ? null : `2027-01-${pad((i % 28) + 1)}`,
    nextTime: i % 4 === 0 ? null : `${pad(9 + (i % 8))}:30`,
    staff: i % 3 === 0 ? [] : [STAFF[i % 10]!.value, ...(i % 2 ? [STAFF[(i + 3) % 10]!.value] : [])],
    abnormal: i % 11 === 0,
    note: i % 8 === 0 ? '軸受けに異音。\n次回に交換を検討。' : '',
    owner: { id: (i % 3) + 1, name: ['第一設備課', '第二設備課', '総務課'][i % 3]! },
  }))
}

export type Visit = { id: string; parentId: string | null; area: string; customer: string; kind: string; minutes: number | null; date: string | null; done: boolean; memo: string }
export function createVisits(): Visit[] {
  const areas = ['東エリア', '西エリア', '南エリア', '北エリア', '中央エリア']
  const out: Visit[] = []
  areas.forEach((a, ai) => {
    out.push({ id: `A${ai + 1}`, parentId: null, area: a, customer: a, kind: '', minutes: null, date: null, done: false, memo: '' })
    for (let j = 0; j < 24; j++)
      out.push({
        id: `V${ai + 1}-${j + 1}`, parentId: `A${ai + 1}`, area: a, customer: `${['青木', '石田', '上田', '遠藤', '岡田', '川口'][j % 6]}ビル ${j + 1}`,
        kind: ['regular', 'urgent', 'estimate'][j % 3]!, minutes: 30 + (j % 4) * 15, date: `2026-12-${pad((j % 27) + 1)}`, done: j % 5 === 0, memo: '',
      })
  })
  return out
}