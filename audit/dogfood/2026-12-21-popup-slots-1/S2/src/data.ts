import type { GridSelectEditorOption } from '@ishibashi0112/spreadsheet-grid-solid'

export type Contact = {
  id: number
  person: string
  company: string | null
  tags: string[]
  callAt: string | null
  due: string | null
  memo: string
}

// 取引先(サーバーにある想定。loadOptions で打った文字に合うものだけを返す)
export const COMPANIES: GridSelectEditorOption[] = [
  ['acme', '青葉商事', '東京・卸', 'あおばしょうじ'],
  ['bento', '弁天フーズ', '大阪・食品', 'べんてんふーず'],
  ['cobalt', 'コバルト工業', '名古屋・製造', 'こばるとこうぎょう'],
  ['daichi', '大地ファーム', '北海道・農業', 'だいちふぁーむ'],
  ['ebisu', '恵比寿物流', '東京・物流', 'えびすぶつりゅう'],
  ['fuji', '富士テック', '静岡・IT', 'ふじてっく'],
  ['ginga', '銀河出版', '東京・出版', 'ぎんがしゅっぱん'],
  ['hikari', 'ひかり電機', '福岡・電機', 'ひかりでんき'],
  ['izumi', '泉ケミカル', '千葉・化学', 'いずみけみかる'],
  ['jonan', '城南建設', '神奈川・建設', 'じょうなんけんせつ'],
].map(([value, label, description, searchText]) => ({ value, label, description, searchText, data: { region: description.split('・')[0] } }))

export const TAGS: GridSelectEditorOption[] = [
  { value: 'vip', label: '重要', data: { color: '#dc2626' } },
  { value: 'new', label: '新規', data: { color: '#2563eb' } },
  { value: 'renew', label: '更新', data: { color: '#16a34a' } },
  { value: 'claim', label: '要対応', data: { color: '#d97706' } },
  { value: 'hold', label: '保留', data: { color: '#6b7280' } },
]

// 締め切りが集中している日(カレンダーの日に印を付ける)
export const BUSY_DAYS = new Set(['2026-12-24', '2026-12-25', '2026-12-28', '2027-01-08'])

const pad = (n: number) => String(n).padStart(2, '0')

export function makeContacts(count: number): Contact[] {
  const people = ['佐藤', '鈴木', '高橋', '田中', '伊藤', '渡辺', '山本', '中村', '小林', '加藤']
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    person: `${people[i % people.length]} ${i + 1}`,
    company: i % 11 === 3 ? null : (COMPANIES[i % COMPANIES.length].value as string),
    tags: TAGS.filter((_, t) => (i + t) % 3 === 0).map((t) => t.value),
    callAt: `${pad(9 + (i % 9))}:${pad((i % 4) * 15)}`,
    due: i % 7 === 2 ? null : `2026-12-${pad(1 + (i % 28))}`,
    memo: i % 5 === 0 ? '見積もり送付' : '',
  }))
}

// サーバーの代わり: 少し待ってから、打った文字(読みも)に合う取引先を返す
export function fetchCompanies(query: string, signal: AbortSignal): Promise<GridSelectEditorOption[]> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      const q = query.trim()
      resolve(q === '' ? COMPANIES : COMPANIES.filter((c) => c.label.includes(q) || String(c.description ?? '').includes(q) || String(c.searchText ?? '').includes(q)))
    }, 250)
    signal.addEventListener('abort', () => {
      clearTimeout(timer)
      reject(new DOMException('aborted', 'AbortError'))
    })
  })
}