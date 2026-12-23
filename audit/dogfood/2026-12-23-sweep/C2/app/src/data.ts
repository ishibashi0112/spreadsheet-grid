export type Person = { id: number; name: string }
export type Vendor = { id: string; name: string; rank: number }
export type Equip = {
  id: string; code: string; name: string; site: string
  owner: Person | null; vendor: Vendor | null; tags: string[]
  nextDate: string; visitAt: string; startAt: string
  hours: number | null; cost: number | null; status: 'ok' | 'watch' | 'down'; memo: string
}
export const PEOPLE = [
  { id: 1, name: '田中', team: '第一保全', color: '#0ea5e9' },
  { id: 2, name: '佐藤', team: '第二保全', color: '#22c55e' },
  { id: 3, name: '青木', team: '電気', color: '#f97316' },
  { id: 4, name: '佐藤', team: '電気', color: '#a855f7' }, // 同姓
  { id: 5, name: '森', team: '外注', color: '#64748b' },
]
export const SITES = ['東京', '大阪', '名古屋', '福岡']
export const TAGS = ['油圧', '電気', '空圧', '制御', '冷却', '安全']
export const VENDORS: Vendor[] = [
  { id: 'v1', name: '山田製作', rank: 1 }, { id: 'v2', name: '北陸機工', rank: 2 }, { id: 'v3', name: '南光電機', rank: 3 },
]
export const STATUS = { ok: '正常', watch: '要観察', down: '停止中' } as const
const pad = (n: number, w = 2) => String(n).padStart(w, '0')
export const person = (id: number): Person => { const p = PEOPLE.find((x) => x.id === id)!; return { id: p.id, name: p.name } }
export function makeRows(n: number): Equip[] {
  const kinds = ['プレス機', 'コンプレッサー', 'ボイラー', '搬送ロボット', '射出成形機', '冷却塔', '旋盤']
  return Array.from({ length: n }, (_, i) => ({
    id: `E${pad(i + 1, 4)}`, code: `EQ-${pad(i + 1, 4)}`, name: `${kinds[i % 7]} ${i + 1}号`, site: SITES[(i * 3) % 4],
    owner: i % 9 === 8 ? null : person((i % 5) + 1), vendor: i % 11 === 10 ? null : { ...VENDORS[i % 3] },
    tags: TAGS.filter((_, t) => (i + t) % 3 === 0), nextDate: `2027-${pad((i % 12) + 1)}-${pad(((i * 7) % 28) + 1)}`,
    visitAt: `2027-01-${pad((i % 28) + 1)}T${pad(8 + (i % 9))}:30`, startAt: `${pad(8 + (i % 8))}:${i % 2 ? '30' : '00'}`,
    hours: (i * 37) % 900, cost: ((i * 13) % 200) * 1000, status: (['ok', 'ok', 'watch', 'down'] as const)[i % 4], memo: i % 5 === 0 ? `要確認 ${i}` : '',
  }))
}
let seq = 0
export const blank = (): Equip => {
  seq += 1
  return { id: `N${seq}`, code: `NEW-${seq}`, name: '', site: '', owner: null, vendor: null, tags: [], nextDate: '', visitAt: '', startAt: '', hours: null, cost: null, status: 'ok', memo: '' }
}
