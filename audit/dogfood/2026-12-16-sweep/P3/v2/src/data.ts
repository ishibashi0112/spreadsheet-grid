// センサーの記録を作る(決まった乱数で、何度開いても同じ行)
export type Reading = {
  id: number
  site: string
  line: string
  sensor: string
  kind: string
  status: string
  ts: string
  temp: number
  humidity: number
  pressure: number
  vibration: number
  current: number
  voltage: number
  power: number
  rpm: number
  flow: number
  level: number
  co2: number
  noise: number
  lux: number
  ph: number
  battery: number
  delta: number
  operator: string
  note: string
}

export const SITES = ['東京第一', '東京第二', '横浜', '名古屋', '大阪', '神戸', '福岡', '札幌']
export const LINES = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6']
export const KINDS = ['温度', '湿度', '圧力', '振動', '電流']
export const STATUSES = ['正常', '正常', '正常', '正常', '注意', '異常', '停止']
export const OPERATORS = ['佐藤', '鈴木', '高橋', '田中', '伊藤', '渡辺', '山本', '中村', '小林', '加藤', '吉田', '山田', '佐々木', '山口', '松本', '井上', '木村', '林', '斎藤', '清水']
const SENSORS = Array.from({ length: 5000 }, (_, i) => `S-${String(i + 1).padStart(4, '0')}`)
const NOTES = ['', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '点検済み', '要確認', '交換予定', '異音あり']

export function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const pad = (n: number) => String(n).padStart(2, '0')
const round1 = (n: number) => Math.round(n * 10) / 10
const round2 = (n: number) => Math.round(n * 100) / 100

export function makeRows(count: number, seed = 42): Reading[] {
  const rand = mulberry32(seed)
  const base = Date.UTC(2026, 11, 1, 0, 0, 0)
  const rows: Reading[] = new Array(count)
  for (let i = 0; i < count; i++) {
    const t = new Date(base + i * 2_000)
    const sensorIndex = Math.floor(rand() * SENSORS.length)
    rows[i] = {
      id: i + 1,
      site: SITES[sensorIndex % SITES.length],
      line: LINES[sensorIndex % LINES.length],
      sensor: SENSORS[sensorIndex],
      kind: KINDS[sensorIndex % KINDS.length],
      status: STATUSES[Math.floor(rand() * STATUSES.length)],
      ts: `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())} ${pad(t.getUTCHours())}:${pad(t.getUTCMinutes())}:${pad(t.getUTCSeconds())}`,
      temp: round1(15 + rand() * 30),
      humidity: round1(30 + rand() * 50),
      pressure: Math.round(990 + rand() * 40),
      vibration: round2(rand() * 8),
      current: round1(rand() * 40),
      voltage: Math.round(195 + rand() * 30),
      power: Math.round(rand() * 9000),
      rpm: Math.round(600 + rand() * 3000),
      flow: round1(rand() * 120),
      level: Math.round(rand() * 100),
      co2: Math.round(400 + rand() * 1600),
      noise: Math.round(40 + rand() * 50),
      lux: Math.round(rand() * 2000),
      ph: round2(5 + rand() * 4),
      battery: Math.round(rand() * 100),
      delta: round1(rand() * 60 - 30),
      operator: OPERATORS[Math.floor(rand() * OPERATORS.length)],
      note: NOTES[Math.floor(rand() * NOTES.length)],
    }
  }
  return rows
}

// ライブ更新: 1 回ぶん(50 行)の値を変えた新しい配列を返す
export function tick(prev: readonly Reading[], rand: () => number, hot: number): Reading[] {
  const next = prev.slice()
  const n = next.length
  if (n === 0) return next
  for (let k = 0; k < 50; k++) {
    // 半分は見えていそうな先頭付近、半分は全体から
    const i = k < 25 ? Math.min(n - 1, Math.floor(rand() * Math.min(hot, n))) : Math.floor(rand() * n)
    const row = next[i]
    const temp = round1(Math.min(60, Math.max(-10, row.temp + (rand() - 0.5) * 4)))
    next[i] = {
      ...row,
      temp,
      current: round1(Math.max(0, row.current + (rand() - 0.5) * 3)),
      power: Math.max(0, Math.round(row.power + (rand() - 0.5) * 800)),
      vibration: round2(Math.max(0, row.vibration + (rand() - 0.5))),
      delta: round1(Math.max(-30, Math.min(30, row.delta + (rand() - 0.5) * 6))),
      status: temp > 50 ? '異常' : temp > 42 ? '注意' : row.status === '停止' ? '停止' : '正常',
    }
  }
  return next
}
