export type Booking = {
  id: number
  title: string
  room: string
  date: string | null
  start: string | null
  slot: string | null
  status: 'held' | 'tentative' | 'cancelled'
}

export const ROOMS = [
  { value: 'sakura', label: '桜', description: '3F・6 名', data: { color: '#f472b6', floor: 3 } },
  { value: 'kaede', label: '楓', description: '3F・10 名', data: { color: '#f97316', floor: 3 } },
  { value: 'matsu', label: '松', description: '5F・20 名', data: { color: '#16a34a', floor: 5 } },
  { value: 'take', label: '竹', description: '5F・4 名', data: { color: '#0ea5e9', floor: 5 } },
]

export const STATUSES = [
  { value: 'held', label: '確定', data: { tone: 'bg-teal-100 text-teal-900 dark:bg-teal-900 dark:text-teal-100' } },
  { value: 'tentative', label: '仮押さえ', data: { tone: 'bg-amber-100 text-amber-900 dark:bg-amber-900 dark:text-amber-100' } },
  { value: 'cancelled', label: '取消', data: { tone: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200' } },
]

// 2026 年末と 2027 年始の祝日(印を付けるだけ)
export const HOLIDAYS = new Set(['2026-12-23', '2027-01-01', '2027-01-11', '2027-02-11'])

const pad = (n: number) => String(n).padStart(2, '0')

export function makeBookings(count: number): Booking[] {
  const rows: Booking[] = []
  for (let i = 0; i < count; i += 1) {
    const day = 1 + (i % 28)
    const month = 12 + Math.floor(i / 28) // 12, 13 = 翌年 1 月
    const y = month > 12 ? 2027 : 2026
    const m = month > 12 ? month - 12 : month
    rows.push({
      id: i + 1,
      title: `打ち合わせ ${i + 1}`,
      room: ROOMS[i % ROOMS.length].value,
      date: i % 9 === 4 ? null : `${y}-${pad(m)}-${pad(day)}`,
      start: `${y}-${pad(m)}-${pad(day)}T${pad(9 + (i % 8))}:${i % 2 ? '30' : '00'}`,
      slot: `${pad(9 + (i % 9))}:${i % 2 ? '30' : '00'}`,
      status: STATUSES[i % 3].value as Booking['status'],
    })
  }
  return rows
}