// /lazy の入口のページ(index.html)
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { SpreadsheetGrid } from '@ishibashi0112/spreadsheet-grid/lazy'
import '@ishibashi0112/spreadsheet-grid/style.css'
import './index.css'
import { App } from './App'
import { installFakeWebmcp } from './fakeWebmcp'

const search = new URLSearchParams(location.search)
if (search.get('fakeWebmcp') === '1') {
  installFakeWebmcp()
}
const app = <App entry="lazy" Grid={SpreadsheetGrid} />
createRoot(document.getElementById('root')!).render(search.get('strict') === '0' ? app : <StrictMode>{app}</StrictMode>)