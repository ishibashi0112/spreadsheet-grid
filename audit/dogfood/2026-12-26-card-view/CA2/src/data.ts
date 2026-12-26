export type Person = { id: number; name: string }
export const PEOPLE: Person[] = [
  { id: 1, name: '田中 花子' }, { id: 2, name: '佐藤 健' }, { id: 3, name: '青木 真' }, { id: 4, name: '佐藤 健' }, { id: 5, name: '小林 遥' },
]
export type Order = { id: number; no: string; customer: string; status: string; orderDate: string; dueDate: string | null; amount: number; urgent: boolean; tags: string[]; rep: string; note: string }
export const STATUS = ['受付', '手配中', '出荷済', '請求済', '取消'].map((s) => ({ value: s, label: s }))
export const TAGS = ['至急', '新規', '大口', '分納', '輸出', '要確認'].map((s) => ({ value: s, label: s }))
const CUSTOMERS = ['青空商事', '東都電機', '北斗精工', '南風物産', '西日本機械', '中央化学', '富士见製作所', '株式会社とても長い名前の取引先ホールディングス東日本第二営業部']
const day = (n: number) => { const d = new Date(Date.UTC(2026, 0, 5)); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
export function makeOrders(n: number): Order[] {
  return Array.from({ length: n }, (_, i) => ({
    id: i + 1, no: 'J' + String(100001 + i), customer: CUSTOMERS[(i * 7) % CUSTOMERS.length]!, status: STATUS[(i * 3) % 5]!.value,
    orderDate: day(i % 300), dueDate: i % 11 === 0 ? null : day((i % 300) + 14), amount: ((i * 7919) % 5000) * 100, urgent: i % 9 === 0,
    tags: i % 4 === 0 ? ['新規'] : i % 7 === 0 ? ['至急', '大口'] : [], rep: String((i % 5) + 1), note: i % 13 === 0 ? '1 行目\n2 行目' : '',
  }))
}
export type Kind = '品' | '作業' | '有無' | '日'
export type Line = {
  id: number; kind?: 'label'; section: string; item: string; qty: number | null; price: number | null; discount: number | null
  orderDate: string; dueDate: string | null; owner: Person | null; ownerRaw: Person | null; color: string; rating: number
  type: Kind; spec: string | number | boolean | null; tags: string[]; checked: boolean; note: string; material: string | null
}
export const MATERIALS = Array.from({ length: 300 }, (_, i) => ({ value: `M${String(i + 1).padStart(3, '0')}`, label: `${['鉄', 'アルミ', '樹脂', '銅', '真鍮'][i % 5]}板 ${i + 1}mm`, description: `棚 ${String.fromCharCode(65 + (i % 26))}-${i % 9}` }))
export const COLORS = ['赤', '青', '緑', '黄', '黒', '白']
const ITEMS = ['フレーム', '外装パネル', 'モーター', '制御盤', '配線工事', '試運転', 'ボルト一式', '搬入費']
export function makeLines(n: number): Line[] {
  return Array.from({ length: n }, (_, i) => {
    const type = (['品', '作業', '有無', '日'] as const)[i % 4]!
    return {
      id: i + 1, section: ['本体', '付属品', '工事'][Math.floor(i / 10) % 3]!, item: `${ITEMS[i % ITEMS.length]} ${i + 1}`, qty: (i % 12) + 1, price: ((i * 37) % 90 + 10) * 100,
      discount: i % 6 === 0 ? 500 : 0, orderDate: day(i % 60), dueDate: day((i % 60) + 20), owner: i % 8 === 0 ? null : PEOPLE[i % 5]!, ownerRaw: PEOPLE[(i + 1) % 5]!,
      color: COLORS[i % 6]!, rating: i % 6, type, spec: type === '品' ? 'A-' + i : type === '作業' ? i : type === '有無' ? i % 8 === 2 : day(i), tags: i % 5 === 0 ? ['至急', '新規'] : [],
      checked: i % 3 === 0, note: i % 10 === 3 ? '改行\nあり' : '', material: i % 3 ? MATERIALS[i % 300]!.value : null,
    }
  })
}
export function withLabels(lines: Line[]): Line[] {
  const out: Line[] = []
  let last = ''
  let k = 0
  for (const l of lines) { if (l.section !== last) { last = l.section; k += 1; out.push({ ...l, id: -k, kind: 'label', item: `${last}(その ${k})` }) } out.push(l) }
  return out
}