// 取引明細のデータ(生成)。同じ seed なら同じ行になる。
export type Txn = {
  id: string
  date: string
  dept: string
  account: string
  memo: string
  amount: number | null
  owner: string
  status: string
  parentId?: string | null
  kind?: 'label'
  label?: string
}

export const DEPTS = ['営業一部', '営業二部', '経理部', '総務部', '開発部', '製造部', '購買部', '人事部']
export const ACCOUNTS = ['売上高', '仕入高', '旅費交通費', '通信費', '消耗品費', '支払手数料', '広告宣伝費', '接待交際費']
export const OWNERS = ['佐藤 健', '鈴木 花子', '高橋 誠', '田中 美咲', '伊藤 大輔', '渡辺 由美', '山本 翔', '中村 彩']
export const STATUSES = ['未承認', '承認済', '差戻し']
const MEMOS = ['取引先との打合せ', '備品の購入', '出張(大阪)', '出張(福岡)', '月額利用料', '振込手数料', '展示会の出展', '書籍代', 'タクシー代', '会議の飲食']

function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

const pad = (n: number, w: number) => String(n).padStart(w, '0')

function dayString(offset: number) {
  const d = new Date(Date.UTC(2026, 3, 1 + offset))
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1, 2)}-${pad(d.getUTCDate(), 2)}`
}

export function makeTransactions(count: number, seed = 42): Txn[] {
  const r = rng(seed)
  const rows: Txn[] = []
  const days = 183
  for (let i = 0; i < count; i++) {
    const day = Math.floor((i / count) * days)
    const dept = DEPTS[Math.floor(r() * DEPTS.length)]
    const account = ACCOUNTS[Math.floor(r() * ACCOUNTS.length)]
    rows.push({
      id: `T${pad(i + 1, 6)}`,
      date: dayString(day),
      dept,
      account,
      memo: MEMOS[Math.floor(r() * MEMOS.length)],
      amount: Math.round(r() * 500) * 100 + 100,
      owner: OWNERS[Math.floor(r() * OWNERS.length)],
      status: STATUSES[Math.floor(r() * 10) < 6 ? 1 : Math.floor(r() * 10) < 8 ? 0 : 2],
    })
  }
  // 日付 → 部門の順に並べる(同じ日付・部門が続くので結合の点検に使える)
  rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.dept < b.dept ? -1 : a.dept > b.dept ? 1 : 0))
  return rows
}

// 月の見出し(ラベル行)を挟む
export function withMonthLabels(rows: Txn[]): Txn[] {
  const out: Txn[] = []
  let month = ''
  for (const row of rows) {
    const m = row.date.slice(0, 7)
    if (m !== month) {
      month = m
      out.push({ id: `L-${m}`, kind: 'label', label: `${Number(m.slice(0, 4))}年${Number(m.slice(5, 7))}月`, date: '', dept: '', account: '', memo: '', amount: null, owner: '', status: '' })
    }
    out.push(row)
  }
  return out
}

// 部門 → 勘定科目 → 明細の木
export function makeTree(perAccount = 40, seed = 7): Txn[] {
  const r = rng(seed)
  const rows: Txn[] = []
  let n = 0
  for (const dept of DEPTS) {
    const deptId = `D-${dept}`
    rows.push({ id: deptId, parentId: null, date: '', dept, account: '', memo: `${dept}の計`, amount: null, owner: '', status: '' })
    for (const account of ACCOUNTS) {
      const accId = `A-${dept}-${account}`
      rows.push({ id: accId, parentId: deptId, date: '', dept, account, memo: `${account}の計`, amount: null, owner: '', status: '' })
      for (let k = 0; k < perAccount; k++) {
        n++
        rows.push({
          id: `T${pad(n, 6)}`,
          parentId: accId,
          date: dayString(Math.floor(r() * 183)),
          dept,
          account,
          memo: MEMOS[Math.floor(r() * MEMOS.length)],
          amount: Math.round(r() * 500) * 100 + 100,
          owner: OWNERS[Math.floor(r() * OWNERS.length)],
          status: STATUSES[Math.floor(r() * 3)],
        })
      }
    }
  }
  return rows
}
