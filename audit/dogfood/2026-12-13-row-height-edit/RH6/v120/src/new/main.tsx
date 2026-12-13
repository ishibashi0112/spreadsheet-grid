import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Inventory } from './Inventory'
import { createParts } from '../data'
import { push } from '../log'
import '../index.css'

const n = Number(new URLSearchParams(location.search).get('n') ?? 2000)
const rows = createParts(n)
;(window as unknown as { __initialRows: unknown }).__initialRows = rows

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Inventory
      initialRows={rows}
      onSave={(r) => push('save', { length: r.length })}
      onRowsChangeSpy={(r) => push('onRowsChange', { length: r.length })}
      onRowEditStop={(p) => push('onRowEditStop', { rowKey: p.rowKey, rowIndex: p.rowIndex, reason: p.reason, changed: p.changed, row: p.row })}
    />
  </StrictMode>,
)
