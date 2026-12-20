// 全部入りの入口のページ(full.html)。同じ道具の呼び出しの結果を /lazy と比べる
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { SpreadsheetGrid } from '@ishibashi0112/spreadsheet-grid'
import '@ishibashi0112/spreadsheet-grid/style.css'
import './index.css'
import { App } from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App entry="full" Grid={SpreadsheetGrid} />
  </StrictMode>,
)