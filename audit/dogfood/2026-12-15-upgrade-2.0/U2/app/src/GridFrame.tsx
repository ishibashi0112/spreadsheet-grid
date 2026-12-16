// 行の型を受ける自作の包み部品(1.x では <T> だけだとグリッドへ渡す所で TS2322 になるので extends object を付けていた)
import { SpreadsheetGrid, type SpreadsheetGridProps } from '@ishibashi0112/spreadsheet-grid-solid'

export function GridFrame<T extends object>(props: SpreadsheetGridProps<T>) {
  return (
    <div class="grid-frame" style={{ height: '100%' }}>
      <SpreadsheetGrid {...props} />
    </div>
  )
}