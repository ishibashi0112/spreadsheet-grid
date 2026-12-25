export type Row = { id: number; parent: number | null; code: string; name: string; dept: string; owner: string; start: string; at: string; hours: number | null; cost: number | null; done: boolean; tags: string[]; memo: string; kind: string }
export const DEPTS = ['設計', '製造', '検査', '出荷']
export const OWNERS = ['田中', '佐藤', '森', '青木']
export const TAGS = ['急ぎ', '外注', '再作', '試作']
let s = 7
const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)
const pick = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)]!
export function makeRow(id: number, parent: number | null = null): Row {
  return { id, parent, code: `K-${String(id).padStart(4, '0')}`, name: `工程${id}`, dept: DEPTS[Math.floor((id - 1) / 3) % 4]!, owner: pick(OWNERS), start: `2026-${String(1 + (id % 12)).padStart(2, '0')}-${String(1 + (id % 28)).padStart(2, '0')}`, at: `2026-05-${String(1 + (id % 28)).padStart(2, '0')}T0${id % 9}:30`, hours: (id * 7) % 50, cost: (id * 1371) % 90000, done: id % 3 === 0, tags: id % 4 === 0 ? [TAGS[0]!, TAGS[2]!] : id % 4 === 1 ? [TAGS[1]!] : [], memo: id % 5 === 0 ? `長いメモ ${'あいうえお'.repeat(id % 7)}` : `メモ${id}`, kind: id % 7 === 0 ? 'wide' : 'n' }
}
export function makeRows(n: number): Row[] { s = 7; const o: Row[] = []; for (let i = 1; i <= n; i++) o.push(makeRow(i, i % 6 === 1 ? null : i % 6 === 2 ? i - 1 : i - (i % 6 || 6) + 1 )); return o }
let nextId = 10000
export const blank = (): Row => ({ id: ++nextId, parent: null, code: '', name: '', dept: '', owner: '', start: '', at: '', hours: null, cost: null, done: false, tags: [], memo: '', kind: 'n' })