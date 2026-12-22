export type Status = 'draft' | 'waiting' | 'approved' | 'rejected'
export type Expense = {
  id: string
  title: string
  amount: number
  status: Status
  applicant: { id: number; name: string; dept: string }
  tags: string[]
  receipt: { file: string } | null
  comment: string
}
export const STATUS: Record<Status, string> = { draft: '下書き', waiting: '承認待ち', approved: '承認済み', rejected: '差し戻し' }
const PEOPLE = [
  { id: 1, name: '青木', dept: '営業' },
  { id: 2, name: '石田', dept: '開発' },
  { id: 3, name: '上野', dept: '総務' },
]
const TITLES = ['新幹線', '宿泊', '会食', '書籍', '備品']
const TAGS = [['出張'], ['出張', '急ぎ'], ['接待'], [], ['備品', '急ぎ']]
const STATUSES: Status[] = ['waiting', 'waiting', 'approved', 'draft', 'rejected', 'waiting']
export const makeExpenses = (count: number): Expense[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `E-${1001 + i}`,
    title: TITLES[i % 5],
    amount: 1200 + ((i * 7919) % 90) * 1000,
    status: STATUSES[i % 6],
    applicant: PEOPLE[i % 3],
    tags: TAGS[i % 5],
    receipt: i % 4 === 3 ? null : { file: `r-${i}.pdf` },
    comment: '',
  }))