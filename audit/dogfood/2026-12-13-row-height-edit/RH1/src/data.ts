// 受注のデータ(生成)。決まった種から作るので、毎回同じ行になる。
export type OrderStatus = '受付' | '手配中' | '出荷済' | '保留' | '取消'

export type Order = {
  id: number
  orderNo: string
  customer: string
  rep: string
  orderDate: string | null
  dueDate: string | null
  qty: number | null
  unitPrice: number | null
  status: OrderStatus
  confirmed: boolean
  note: string
}

export const STATUSES: OrderStatus[] = ['受付', '手配中', '出荷済', '保留', '取消']

export const REPS = [
  '佐藤 健太', '鈴木 美咲', '高橋 翔', '田中 優子', '伊藤 大輔', '渡辺 さくら', '山本 拓也', '中村 彩',
  '小林 直樹', '加藤 由美', '吉田 誠', '山田 花子', '佐々木 亮', '山口 真由', '松本 健', '井上 愛',
  '木村 悠真', '林 千尋', '斎藤 大樹', '清水 結衣', '山崎 颯', '森 美穂', '池田 蓮', '橋本 楓',
  '阿部 陽介', '石川 葵', '山下 隼人', '中島 莉子', '石井 慎也', '小川 奈々',
]

const COMPANY_HEAD = ['東和', '北斗', '三栄', '大和', '富士', '光陽', '日進', '昭和', '平和', '中央', '新星', '朝日', '青葉', '丸山', '旭']
const COMPANY_TAIL = ['商事', '工業', '電機', '精密', '物産', '製作所', '食品', '化成', '運輸', '建設']
const COMPANY_FORM = ['株式会社', '有限会社', '']

const NOTES_SHORT = ['', '', '', '至急', '分納可', '午前着', '要連絡', '']
const NOTES_LONG = [
  '先方の倉庫が改装中のため、納品先を第二倉庫(川崎市)に変更。搬入は 13 時以降で、事前に担当の山本様へ電話すること。',
  '前回の出荷で外箱の破損があったので、今回は緩衝材を多めに入れる。検品の立ち会いあり。',
  '請求は月末締め翌月末払い。\n見積書の番号と合わせて請求書に記載のこと。',
  '数量は確定ではない。来週の会議で決まり次第、先方から連絡がある予定(担当: 購買部 田中様)。',
]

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

const pad = (n: number) => String(n).padStart(2, '0')
const toDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export function createOrders(count: number, seed = 20261213): Order[] {
  const rand = mulberry32(seed)
  const pick = <T,>(list: readonly T[]) => list[Math.floor(rand() * list.length)] as T
  const base = new Date(2026, 9, 1)
  const orders: Order[] = []
  for (let i = 0; i < count; i++) {
    const form = pick(COMPANY_FORM)
    const name = `${pick(COMPANY_HEAD)}${pick(COMPANY_TAIL)}`
    const customer = form === '株式会社' && rand() < 0.5 ? `${form}${name}` : form ? `${name}${form}` : name
    const order = new Date(base.getTime() + Math.floor(rand() * 70) * 86400000)
    const due = new Date(order.getTime() + (3 + Math.floor(rand() * 30)) * 86400000)
    const confirmed = rand() < 0.2
    const note = rand() < 0.12 ? pick(NOTES_LONG) : pick(NOTES_SHORT)
    orders.push({
      id: i + 1,
      orderNo: `J-${String(260001 + i)}`,
      customer,
      rep: pick(REPS),
      orderDate: toDate(order),
      dueDate: toDate(due),
      qty: 1 + Math.floor(rand() * 200),
      unitPrice: Math.round((100 + rand() * 49900) / 10) * 10,
      status: confirmed ? pick(['手配中', '出荷済'] as const) : pick(STATUSES),
      confirmed,
      note,
    })
  }
  return orders
}
