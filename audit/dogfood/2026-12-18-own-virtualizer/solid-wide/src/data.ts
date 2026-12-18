// 受注・在庫の横長の表のデータと列の定義(前の版と後の版で同じものを作るため、乱数は種を固定する)
import { numberFormatter, type GridColumn, type GridColumnGroup } from '@ishibashi0112/spreadsheet-grid-solid'

export type Row = {
  id: number
  code: string
  name: string
  customer: string
  region: string
  category: string
  status: string
  total: number
  [key: string]: string | number
}

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const REGIONS = ['北海道', '東北', '関東', '中部', '近畿', '中国', '四国', '九州', '沖縄']
const CATEGORIES = ['食品', '飲料', '日用品', '文具', '家電', '衣料', '工具', '医薬品', '雑貨', '書籍', '玩具', '園芸']
const STATUSES = ['受付', '出荷待ち', '出荷済み', '保留', '取消']
const PRODUCTS = ['ボールペン', 'ノート', 'コピー用紙', '洗剤', 'タオル', '電池', 'ケーブル', '紙コップ', 'ラップ', '付箋', 'ファイル', '封筒']
export const CUSTOMER_COUNT = 3000
const CUSTOMERS = Array.from({ length: CUSTOMER_COUNT }, (_, i) => `顧客${String(i + 1).padStart(4, '0')} 商事`)

const MONTHS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'))
// 月ごとの指標(売上・数量・原価・粗利)
const METRICS = [
  { prefix: 's', title: '売上', group: 'sales' },
  { prefix: 'q', title: '数量', group: 'qty' },
  { prefix: 'c', title: '原価', group: 'cost' },
  { prefix: 'g', title: '粗利', group: 'gross' },
] as const

// 雑多な列(備考・担当・倉庫ごとの在庫など)。150 列の表で足りない分をこれで埋める
const MISC_COUNT = 92
const MISC_KINDS = ['text', 'number', 'number', 'text', 'number'] as const

function miscKind(i: number) {
  return MISC_KINDS[i % MISC_KINDS.length]
}

export function makeRows(count: number): Row[] {
  const rand = mulberry32(20261218)
  const rows: Row[] = []
  for (let i = 0; i < count; i++) {
    const row: Row = {
      id: i + 1,
      code: `P-${String(i + 1).padStart(6, '0')}`,
      name: `${PRODUCTS[Math.floor(rand() * PRODUCTS.length)]} ${Math.floor(rand() * 900 + 100)}型`,
      customer: CUSTOMERS[Math.floor(rand() * CUSTOMER_COUNT)],
      region: REGIONS[Math.floor(rand() * REGIONS.length)],
      category: CATEGORIES[Math.floor(rand() * CATEGORIES.length)],
      status: STATUSES[Math.floor(rand() * STATUSES.length)],
      total: 0,
    }
    let total = 0
    for (const m of MONTHS) {
      const qty = Math.floor(rand() * 500)
      const price = Math.floor(rand() * 900 + 100)
      const sales = qty * price
      const cost = Math.floor(sales * (0.5 + rand() * 0.4))
      row[`s${m}`] = sales
      row[`q${m}`] = qty
      row[`c${m}`] = cost
      row[`g${m}`] = sales - cost
      total += sales
    }
    row.total = total
    for (let k = 0; k < MISC_COUNT; k++) {
      const key = `m${String(k + 1).padStart(3, '0')}`
      row[key] = miscKind(k) === 'text' ? `備考${k + 1}-${Math.floor(rand() * 1000)}` : Math.floor(rand() * 100000) / 10
    }
    rows.push(row)
  }
  return rows
}

// 幅は列のキーから決める(まちまちにする)
function widthFor(key: string) {
  let h = 0
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0
  const widths = [64, 72, 84, 96, 110, 128, 150, 180, 220, 260]
  return widths[h % widths.length]
}

const yen = numberFormatter({ maximumFractionDigits: 0 })

function metricColumn(prefix: string, title: string, m: string): GridColumn<Row> {
  const key = `${prefix}${m}`
  return {
    key,
    title: `${Number(m)}月 ${title}`,
    width: widthFor(key),
    align: 'right',
    filterType: 'number',
    editor: { type: 'number' },
    editable: true,
    valueFormatter: yen,
  }
}

function miscColumn(k: number): GridColumn<Row> {
  const key = `m${String(k + 1).padStart(3, '0')}`
  const kind = miscKind(k)
  return kind === 'text'
    ? { key, title: `備考 ${k + 1}`, width: widthFor(key), filterType: 'text', editable: true }
    : { key, title: `在庫 ${k + 1}`, width: widthFor(key), align: 'right', filterType: 'number', editor: { type: 'number' }, editable: true }
}

/** 150 列(左に 1 列・右に 2 列を固定)か 40 列 */
export function makeColumns(mode: 'wide' | 'narrow'): GridColumn<Row>[] {
  const left: GridColumn<Row>[] = [{ key: 'code', title: '品番', width: 110, pinned: 'left', filterType: 'text' }]
  const base: GridColumn<Row>[] = [
    { key: 'name', title: '品名', width: 180, filterType: 'text', editable: true },
    { key: 'customer', title: '得意先', width: 160, filterType: 'set' },
    { key: 'region', title: '地域', width: 90, filterType: 'set' },
    { key: 'category', title: '分類', width: 100, filterType: 'set' },
  ]
  const right: GridColumn<Row>[] = [
    { key: 'total', title: '年間売上', width: 120, pinned: 'right', align: 'right', filterType: 'number', valueFormatter: yen },
    { key: 'status', title: '状態', width: 96, pinned: 'right', filterType: 'set' },
  ]
  const metrics: GridColumn<Row>[] = []
  const metricSet = mode === 'wide' ? METRICS : METRICS.slice(0, 2)
  for (const metric of metricSet) for (const m of MONTHS) metrics.push(metricColumn(metric.prefix, metric.title, m))
  const total = mode === 'wide' ? 150 : 40
  const miscCount = total - left.length - base.length - right.length - metrics.length
  const misc = Array.from({ length: miscCount }, (_, k) => miscColumn(k))
  return [...left, ...base, ...metrics, ...misc, ...right]
}

/** 列のグループ(売上・数量などを四半期ごとに。四半期は開閉できる) */
export function makeColumnGroups(mode: 'wide' | 'narrow'): GridColumnGroup[] {
  const metricSet = mode === 'wide' ? METRICS : METRICS.slice(0, 2)
  const groups: GridColumnGroup[] = metricSet.map((metric) => ({
    key: metric.group,
    title: metric.title,
    children: [0, 1, 2, 3].map((q) => ({
      key: `${metric.group}-q${q + 1}`,
      title: `第${q + 1}四半期`,
      collapsible: { keep: [`${metric.prefix}${MONTHS[q * 3 + 2]}`] },
      children: MONTHS.slice(q * 3, q * 3 + 3).map((m) => `${metric.prefix}${m}`),
    })),
  }))
  groups.push({ key: 'master', title: '品目', children: ['name', 'customer', 'region', 'category'] })
  return groups
}