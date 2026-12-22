export type Check = {
  id: number
  machine: string
  inspector: string
  result: string
  hours: number | null
  comment: string
}

const MACHINES = ['旋盤 A', '旋盤 B', 'フライス 1', 'プレス 2', '溶接機']
const PEOPLE = ['佐藤', '鈴木', '高橋', '田中']

export function makeChecks(count: number): Check[] {
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    machine: MACHINES[i % MACHINES.length],
    inspector: PEOPLE[i % PEOPLE.length],
    result: ['良', '要整備', '停止'][i % 3],
    hours: (i * 13) % 200,
    comment: i % 5 === 0 ? '油もれを確認' : '',
  }))
}
