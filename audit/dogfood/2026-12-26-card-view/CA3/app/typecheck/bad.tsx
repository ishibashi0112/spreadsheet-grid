import { SpreadsheetGrid, type GridCardViewOptions, type GridColumn, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid-solid'
type Row = { id: number; name: string; qty: number }
const rows: Row[] = []; const columns: GridColumn<Row>[] = [{ key: 'name', title: '名', width: 100 }]
let h!: SpreadsheetGridHandle<Row>
export const ok = <SpreadsheetGrid rows={rows} columns={columns} rowKeyGetter={(r) => r.id} view="cards" cardView={{ title: 'name', subtitle: ['name'], renderCard: (c) => <b>{c.row.name}{c.text('name')}{c.cell('qty')}</b> }} />
// 以下はどれも型エラーになってほしい(E1〜E13)
export const E1 = <SpreadsheetGrid rows={rows} columns={columns} view="card" />
export const E2: GridCardViewOptions<Row> = { title: 1 }
export const E3: GridCardViewOptions<Row> = { subtitle: 'name' }
export const E4: GridCardViewOptions<Row> = { form: 'x' }
export const E5: GridCardViewOptions<Row> = { cardHeight: '96px' }
export const E6: GridCardViewOptions<Row> = { fields: ['name'] }
export const E7: GridCardViewOptions<Row> = { fields: [{ title: 'a', column: ['name'] }] }
export const E8: GridCardViewOptions<Row> = { renderCard: (c) => <b>{c.row.nmae}</b> }
export const E9: GridCardViewOptions<Row> = { renderCrad: () => null }
export const E10 = h.openCard()
export const E11 = h.openCard({ id: 1 })
export const E12 = h.closeCrad()
export const E13: GridCardViewOptions<Row> = { details: 'name' }