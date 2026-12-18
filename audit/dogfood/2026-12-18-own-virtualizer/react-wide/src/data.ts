import type { GridColumn, GridColumnGroup } from '@ishibashi0112/spreadsheet-grid'
import { numberFormatter } from '@ishibashi0112/spreadsheet-grid'

export type Row = Record<string, string | number | null> & { id: number }

// 決まった並びの乱数(前と後の版で同じデータにするため)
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

const DEPTS = ['営業一部', '営業二部', '物流', '購買', '経理', '品質保証', '開発', '総務']
const STATUSES = ['受付', '処理中', '出荷済', '保留', '完了']
const PARTS = ['ボルト', 'ナット', 'ワッシャー', 'ベアリング', 'ギア', 'シャフト', 'バネ', 'パッキン', 'ホース', 'クランプ']
const CITIES = ['東京', '大阪', '名古屋', '福岡', '札幌', '仙台', '広島', '那覇']
const WIDTHS = [64, 80, 96, 110, 120, 140, 160, 180, 200, 240, 260]

export const CENTER_COUNT = 117
export const ROW_COUNT = 5000

export function colKey(i: number) {
  return `c${String(i).padStart(3, '0')}`
}

export function kindOf(i: number): 'num' | 'text' | 'date' | 'city' {
  return (['num', 'text', 'date', 'city'] as const)[i % 4]
}

const FLEX: Record<string, { flex: number; minWidth: number }> = {
  c010: { flex: 1, minWidth: 90 },
  c050: { flex: 2, minWidth: 120 },
  c090: { flex: 1, minWidth: 80 },
}

export function buildColumns(): GridColumn<Row>[] {
  const cols: GridColumn<Row>[] = [
    { key: 'id', title: '番号', width: 70, pinned: 'left', editable: false, align: 'right', filterType: 'number' },
    { key: 'name', title: '取引先', width: 160, pinned: 'left', filterType: 'text' },
    { key: 'dept', title: '部署', width: 110, rowGroup: false, filterType: 'set' },
    { key: 'category', title: '品目', width: 150, filterType: 'set' },
  ]
  for (let i = 3; i <= CENTER_COUNT; i++) {
    const key = colKey(i)
    const kind = kindOf(i)
    const width = WIDTHS[(i * 7) % WIDTHS.length]
    const base: GridColumn<Row> = {
      key,
      title: kind === 'num' ? `数量${i}` : kind === 'date' ? `日付${i}` : kind === 'city' ? `拠点${i}` : `メモ${i}`,
      width,
      ...FLEX[key],
    }
    if (kind === 'num') {
      cols.push({
        ...base,
        align: 'right',
        aggFunc: 'sum',
        filterType: 'number',
        editor: { type: 'number' },
        valueFormatter: numberFormatter(),
      })
    } else if (kind === 'date') {
      cols.push({ ...base, filterType: 'date', editor: { type: 'date' } })
    } else if (kind === 'city') {
      cols.push({ ...base, filterType: 'set' })
    } else {
      cols.push({ ...base, filterType: 'text' })
    }
  }
  cols.push({ key: 'status', title: '状態', width: 100, pinned: 'right', filterType: 'set' })
  return cols
}

export const columnGroups: GridColumnGroup[] = [
  { key: 'g-basic', title: '基本', children: ['id', 'name'] },
  {
    key: 'g-q1',
    title: '第1四半期',
    collapsible: true,
    children: Array.from({ length: 12 }, (_, k) => colKey(12 + k)),
  },
  {
    key: 'g-h2',
    title: '下期',
    children: [
      { key: 'g-q3', title: 'Q3', children: Array.from({ length: 6 }, (_, k) => colKey(30 + k)) },
      {
        key: 'g-q4',
        title: 'Q4',
        collapsible: { keep: [colKey(36)] },
        children: Array.from({ length: 6 }, (_, k) => colKey(36 + k)),
      },
    ],
  },
  { key: 'g-tail', title: '末尾の集計', headerAlign: 'right', children: Array.from({ length: 11 }, (_, k) => colKey(100 + k)) },
]

export function buildRows(): Row[] {
  const rnd = mulberry32(20261218)
  // 品目は 3,000 種類(並びはばらばら)
  const catOrder = Array.from({ length: 3000 }, (_, k) => k)
  for (let k = catOrder.length - 1; k > 0; k--) {
    const j = Math.floor(rnd() * (k + 1))
    const t = catOrder[k]
    catOrder[k] = catOrder[j]
    catOrder[j] = t
  }
  const rows: Row[] = []
  for (let r = 0; r < ROW_COUNT; r++) {
    const c = catOrder[r % 3000]
    const row: Row = {
      id: r + 1,
      name: `取引先${String(Math.floor(rnd() * 900) + 100)}`,
      dept: DEPTS[Math.floor(rnd() * DEPTS.length)],
      category: `${PARTS[c % PARTS.length]}-${String(c).padStart(4, '0')}`,
      status: STATUSES[Math.floor(rnd() * STATUSES.length)],
    }
    for (let i = 3; i <= CENTER_COUNT; i++) {
      const kind = kindOf(i)
      const key = colKey(i)
      if (kind === 'num') row[key] = Math.round(rnd() * 100000) / (i % 3 === 0 ? 100 : 1)
      else if (kind === 'date') {
        const d = new Date(Date.UTC(2026, 0, 1) + Math.floor(rnd() * 365) * 86400000)
        row[key] = d.toISOString().slice(0, 10)
      } else if (kind === 'city') row[key] = CITIES[Math.floor(rnd() * CITIES.length)]
      else row[key] = rnd() < 0.08 ? null : `メモ ${Math.floor(rnd() * 10000)}${rnd() < 0.2 ? ' 長めの説明を書いておく欄' : ''}`
    }
    rows.push(row)
  }
  return rows
}

// ダイアログの中の小さな表
export type SmallRow = { id: number; label: string; [k: string]: string | number }
// 明細の表の選択エディタの候補(3,000 件。列定義の外で 1 回だけ作る)
const PART_OPTIONS = Array.from({ length: 3000 }, (_, c) => {
  const v = `${PARTS[c % PARTS.length]}-${String(c).padStart(4, '0')}`
  return { label: v, value: v }
})

export function buildSmall(): { columns: GridColumn<SmallRow>[]; rows: SmallRow[] } {
  const columns: GridColumn<SmallRow>[] = [
    { key: 'id', title: 'No', width: 60, pinned: 'left', editable: false },
    { key: 'label', title: '名前', width: 140, flex: 1, minWidth: 120 },
  ]
  for (let i = 0; i < 38; i++) {
    const col: GridColumn<SmallRow> = { key: `s${i}`, title: `項目${i}`, width: WIDTHS[(i * 3) % WIDTHS.length] }
    // s3 は検索できる選択、s4 は検索の無い選択(どちらも候補 3,000 件)
    if (i === 3) col.editor = { type: 'select', options: PART_OPTIONS, search: true }
    if (i === 4) col.editor = { type: 'select', options: PART_OPTIONS }
    columns.push(col)
  }
  const rows: SmallRow[] = []
  for (let r = 0; r < 200; r++) {
    const row: SmallRow = { id: r + 1, label: `明細 ${r + 1}` }
    for (let i = 0; i < 38; i++) row[`s${i}`] = (r * 31 + i * 17) % 997
    rows.push(row)
  }
  return { columns, rows }
}