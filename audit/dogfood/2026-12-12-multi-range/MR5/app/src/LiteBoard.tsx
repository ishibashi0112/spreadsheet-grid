// 機能を選んで組み込む(createSpreadsheetGrid)。?page=lite は部品なし、?page=lite2 は部品あり
import { createSignal, onSettled } from 'solid-js'
import {
  createSpreadsheetGrid,
  standardFeatures,
  multiRangeSelectionFeature,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid-solid'
import { createShifts, type Shift } from './data'
import { shiftColumns } from './columns'

const LiteGrid = createSpreadsheetGrid({ features: { ...standardFeatures } })
const LiteGridMulti = createSpreadsheetGrid({ features: { ...standardFeatures, multiRangeSelection: multiRangeSelectionFeature } })

export function LiteBoard(props: { withFeature: boolean }) {
  const [rows, setRows] = createSignal<Shift[]>(createShifts(2000))
  let grid!: SpreadsheetGridHandle<Shift>
  onSettled(() => {
    window.__shift = grid
  })
  window.__shiftRows = () => [...rows()]
  const Grid = props.withFeature ? LiteGridMulti : LiteGrid
  return (
    <div class="grid-area">
      <Grid
        ref={grid}
        rows={rows()}
        columns={shiftColumns}
        onRowsChange={(next) => {
          window.__changes.push({ grid: 'lite', changed: [], added: [], removed: [] })
          setRows(next)
        }}
        rowKeyGetter={(row) => row.id}
        height="100%"
        multiRangeSelection
        fillHandle
      />
    </div>
  )
}
