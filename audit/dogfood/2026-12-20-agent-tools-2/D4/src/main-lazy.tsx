// /lazy の入口のページ(index.html)
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { SpreadsheetGrid } from '@ishibashi0112/spreadsheet-grid/lazy'
import '@ishibashi0112/spreadsheet-grid/style.css'
import './index.css'
import { App } from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App entry="lazy" Grid={SpreadsheetGrid} />
  </StrictMode>,
)