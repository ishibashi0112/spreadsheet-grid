import type { SpreadsheetGridHandle, SpreadsheetGridProps } from '@ishibashi0112/spreadsheet-grid'
import type { Reading } from './data'

export const VERSION_LABEL = 'VERSION(1.0 と同じ props)'

export function useExtraGridProps(_rows: readonly Reading[]): Partial<SpreadsheetGridProps<Reading>> {
  return {}
}

export function liveApply(
  _grid: SpreadsheetGridHandle<Reading> | null,
  setRows: (fn: (prev: Reading[]) => Reading[]) => void,
  fn: (prev: readonly Reading[]) => Reading[],
) {
  setRows((prev) => fn(prev))
}
