// 大きさの比較: 後から読む機能を使わない最小の表だけ(入口は @grid の切り替えで /lazy か全部入り)
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { SpreadsheetGrid } from '@grid'
import '@ishibashi0112/spreadsheet-grid/style.css'

const rows = [{ id: 1, name: 'a' }]
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SpreadsheetGrid rows={rows} columns={[{ key: 'name', title: '名前' }]} rowKeyGetter={(row) => row.id} />
  </StrictMode>,
)
