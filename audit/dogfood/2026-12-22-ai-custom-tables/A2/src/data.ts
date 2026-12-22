export type Grade = 0 | 1 | 2
export type Check = { id: string; section?: string; machine: string; spec: { kw: number; maker: string }; grade: Grade; hours: number; done: boolean }
export const GRADE = ['正常', '要注意', '停止'] as const
export const makeChecks = (): Check[] => {
  const rows: Check[] = []
  for (const [s, section] of ['第一工場', '第二工場'].entries()) {
    rows.push({ id: `S${s + 1}`, section, machine: '', spec: { kw: 0, maker: '' }, grade: 0, hours: 0, done: false })
    for (let i = 0; i < 15; i += 1) {
      rows.push({
        id: `M-${s + 1}${String(i + 1).padStart(2, '0')}`, machine: ['旋盤', 'プレス', 'ボイラー'][i % 3], spec: { kw: 5 + i * 2, maker: ['北川', '南星'][i % 2] },
        grade: (i % 5 === 4 ? 2 : i % 3 === 1 ? 1 : 0) as Grade, hours: 100 + ((i * 379 + s * 50) % 900), done: false,
      })
    }
  }
  return rows
}