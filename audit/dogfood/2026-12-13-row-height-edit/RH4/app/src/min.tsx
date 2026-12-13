// 最小の再現: ?case=server(serverSide)/ ?case=client(clientSide)
import { StrictMode, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@ishibashi0112/spreadsheet-grid/style.css'
import {
  SpreadsheetGrid,
  type GridColumn,
  type ServerSideDataSource,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid'

type Row = { id: number; name: string; email: string }
const params = new URLSearchParams(location.search)
const events: unknown[] = []
const log = (type: string, data?: unknown) => events.push({ type, data: data === undefined ? undefined : JSON.parse(JSON.stringify(data)) })
;(window as unknown as { __min: unknown }).__min = { events, db: () => db }

const columns: GridColumn<Row>[] = [
  { key: 'id', title: 'ID', width: 80, readOnly: true },
  { key: 'name', title: '名前', width: 200, editor: { type: 'text' } },
  { key: 'email', title: 'メール', width: 240, editor: { type: 'text' } },
]
const validateRow = (row: Row) => (row.name ? undefined : { name: '名前は必須です' })
const make = (n: number): Row[] => Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `名前${i + 1}`, email: `u${i + 1}@example.jp` }))

// serverSide
const db = make(200)
const fail = params.get('fail') === '1'
const dataSource: ServerSideDataSource<Row> = {
  initialRowCount: db.length,
  getRows: async ({ startIndex, endIndex }) => {
    await new Promise((r) => setTimeout(r, 300))
    return { rows: db.slice(startIndex, endIndex).map((r) => ({ ...r })), totalRowCount: db.length }
  },
  updateRows: async ({ updates }) => {
    log('updateRows', updates.map((u) => ({ rowKey: u.rowKey, changes: u.changes })))
    await new Promise((r) => setTimeout(r, 500))
    if (fail) throw new Error('保存できませんでした')
    for (const u of updates) Object.assign(db[u.row.id - 1], u.row)
  },
}

function Server() {
  const grid = useRef<SpreadsheetGridHandle<Row>>(null)
  ;(window as unknown as { __grid: unknown }).__grid = grid
  return (
    <div>
      <button data-testid="refresh" onClick={() => grid.current?.refreshServerSide()}>再読み込み</button>
      <button data-testid="noop" onPointerDown={() => log('noopPointerDown')} onMouseDown={() => log('noopMouseDown')} onClick={() => log('noopClick')}>何もしないボタン</button>
      <div style={{ height: 500 }}>
        <SpreadsheetGrid
          ref={grid}
          columns={columns}
          dataSource={dataSource}
          rowKeyGetter={(r) => r.id}
          editMode={params.get('edit') === 'cell' ? 'cell' : 'row'}
          validateRow={validateRow}
          serverSideRefetch={params.get('refetch') === 'keep' ? 'keep' : 'skeleton'}
          pagination={params.get('pagination') === '1' ? { pageSize: 20 } : undefined}
          onRowEditStart={(p) => log('rowEditStart', { rowKey: p.rowKey })}
          onRowEditStop={(p) => log('rowEditStop', { rowKey: p.rowKey, reason: p.reason })}
          onServerSideWriteError={(e, p) => log('writeError', { message: (e as Error).message, updates: p.updates.map((u) => u.changes) })}
        />
      </div>
    </div>
  )
}

function Client() {
  const grid = useRef<SpreadsheetGridHandle<Row>>(null)
  const [rows, setRows] = useState(() => {
    const r = make(5)
    r[2].name = '名前' // 「名前」を空へ置換すると検査で止まる行
    return r
  })
  ;(window as unknown as { __grid: unknown }).__grid = grid
  return (
    <div style={{ height: 400 }}>
      <SpreadsheetGrid
        ref={grid}
        columns={columns}
        rows={rows}
        onRowsChange={(next) => { log('rowsChange', next.filter((r, i) => r !== rows[i]).map((r) => r.id)); setRows(next) }}
        rowKeyGetter={(r) => r.id}
        editMode={params.get('edit') === 'row' ? 'row' : 'cell'}
        validateRow={params.get('validate') === '0' ? undefined : validateRow}
        find={{ replace: true }}
      />
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>{params.get('case') === 'client' ? <Client /> : <Server />}</StrictMode>,
)
