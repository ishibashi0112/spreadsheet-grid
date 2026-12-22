export type Check = { id: number; machine: string; inspector: string; hours: number; stars: number; day: string; comment: string }

const MACHINES = ['旋盤 A', '旋盤 B', 'フライス 1', 'プレス 2', '溶接機']
const PEOPLE = ['佐藤', '鈴木', '高橋', '田中']

export function makeChecks(count: number): Check[] {
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    machine: MACHINES[i % MACHINES.length],
    inspector: PEOPLE[i % PEOPLE.length],
    hours: (i * 13) % 200,
    stars: (i % 5) + 1,
    day: `2026-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`,
    comment: i % 5 === 0 ? '油もれを確認' : '',
  }))
}