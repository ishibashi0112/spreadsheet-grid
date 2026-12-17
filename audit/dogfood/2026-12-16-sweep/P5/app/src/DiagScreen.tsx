// 開発時の知らせが本当にコンソールに出るかの確かめ(わざと本体の一番上で読む)
import { createSignal } from 'solid-js'
import { SpreadsheetGrid, type GridColumn, type CellRenderContext } from '@ishibashi0112/spreadsheet-grid-solid'

type R = { id: number; name: string }
function Bad(props: { ctx: CellRenderContext<R> }) {
  const v = props.ctx.value
  return <b>{String(v)}</b>
}
const columns: GridColumn<R>[] = [{ key: 'name', title: '名前', width: 200, renderCell: (ctx) => <Bad ctx={ctx} /> }]
export function DiagScreen() {
  const [rows, setRows] = createSignal<R[]>([{ id: 1, name: 'a' }, { id: 2, name: 'b' }])
  return <SpreadsheetGrid rows={rows()} columns={columns} onRowsChange={(n) => setRows(n)} rowKeyGetter={(r) => r.id} height={300} />
}
