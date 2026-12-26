import { useRef } from 'react'
import { SpreadsheetGrid } from '@ishibashi0112/spreadsheet-grid'
import type { GridCardContext, GridCardViewOptions, GridColumn, GridView, SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid'
type Row = { id: number; name: string; qty: number; status: string }
const columns: GridColumn<Row>[] = [{ key: 'name', title: '品名', width: 100 }, { key: 'qty', title: '数', width: 80 }]
const rows: Row[] = []
// 正しい形(文書の例)
export const Ok = ({ phone }: { phone: boolean }) => {
  const grid = useRef<SpreadsheetGridHandle<Row>>(null)
  const open = (id: number) => { const r: boolean | undefined = grid.current?.openCard(id); return r }
  void open
  return <SpreadsheetGrid ref={grid} rows={rows} columns={columns} rowKeyGetter={(r) => r.id} onRowsChange={() => {}} view={phone ? 'cards' : 'table'}
    cardView={{ title: 'name', subtitle: ['qty'], value: 'qty', cardHeight: 96, form: 'grid', fields: [{ title: 'a', columns: ['name'] }], renderCard: ({ row, text, cell }) => <div>{row.name}{text('qty')}{cell('qty')}</div> }} />
}
export const v: GridView = 'cards'
export const opt: GridCardViewOptions<Row> = { renderCard: (c: GridCardContext<Row>) => (c.row.qty > 0 ? c.row.name : undefined) }
export const fromState: GridCardViewOptions<Row> = { title: undefined, fields: undefined }
// 間違い
// @ts-expect-error view の打ち間違い
export const E1 = () => <SpreadsheetGrid rows={rows} columns={columns} view="card" />
// @ts-expect-error form の打ち間違い
export const e2: GridCardViewOptions<Row> = { form: 'full' }
// @ts-expect-error 無いキー
export const e3: GridCardViewOptions<Row> = { titel: 'name' }
// @ts-expect-error subtitle は配列
export const e4: GridCardViewOptions<Row> = { subtitle: 'name' }
// @ts-expect-error fields の columns が要る
export const e5: GridCardViewOptions<Row> = { fields: [{ title: 'a' }] }
// @ts-expect-error 行に無い項目
export const e6: GridCardViewOptions<Row> = { renderCard: ({ row }) => <b>{row.nope}</b> }
// @ts-expect-error fields に列のキーをそのまま
export const e7: GridCardViewOptions<Row> = { fields: ['name'] }
// 型では止まらない(列のキーの打ち間違い): 開発時に警告が出るか
export const w1: GridCardViewOptions<Row> = { title: 'nmae', subtitle: ['cdoe'], fields: [{ columns: ['qtty'] }] }