import { useMemo } from 'react'
import type { SpreadsheetGridHandle, SpreadsheetGridProps } from '@ishibashi0112/spreadsheet-grid'
import type { Reading } from './data'

const FULL = new URLSearchParams(location.search).get('full') !== '0'
export const VERSION_LABEL = `2.0.0${FULL ? '(全機能)' : '(1.0 と同じ props)'}`

const limitRow: Reading = {
  id: -1, site: '上限', line: '', sensor: '', kind: '', status: '', ts: '', temp: 45, humidity: 80, pressure: 1030,
  vibration: 6, current: 35, voltage: 230, power: 8000, rpm: 3500, flow: 110, level: 95, co2: 1800, noise: 85,
  lux: 1800, ph: 8.5, battery: 100, delta: 30, operator: '', note: '',
}

export function useExtraGridProps(rows: readonly Reading[]): Partial<SpreadsheetGridProps<Reading>> {
  const average = useMemo<Reading>(() => {
    let temp = 0, humidity = 0, current = 0, power = 0
    for (const r of rows) { temp += r.temp; humidity += r.humidity; current += r.current; power += r.power }
    const n = rows.length || 1
    return { ...limitRow, id: -2, site: '全体の平均', temp: Math.round((temp / n) * 10) / 10, humidity: Math.round((humidity / n) * 10) / 10,
      current: Math.round((current / n) * 10) / 10, power: Math.round(power / n) }
  }, [rows])
  const top = useMemo(() => [limitRow], [])
  const bottom = useMemo(() => [average], [average])
  if (!FULL) return {}
  return { headerFilters: true, pinnedTopRows: top, pinnedBottomRows: bottom }
}

export function liveApply(
  grid: SpreadsheetGridHandle<Reading> | null,
  setRows: (fn: (prev: Reading[]) => Reading[]) => void,
  fn: (prev: readonly Reading[]) => Reading[],
) {
  // 外からのライブの更新は履歴に積まない(applyRows の undoable: false)
  if (FULL && grid) grid.applyRows((prev) => fn(prev), { undoable: false })
  else setRows((prev) => fn(prev))
}
