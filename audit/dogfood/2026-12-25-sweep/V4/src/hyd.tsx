import '@ishibashi0112/spreadsheet-grid/style.css'
import { hydrateRoot } from 'react-dom/client'
import { App } from './ssrapp'
;(window as any).__e = []
hydrateRoot(document.getElementById('root')!, <App s={new URLSearchParams(location.search).get('s')!} />, { onRecoverableError: (e: any) => { (window as any).__full = String(e?.message); (window as any).__e.push(String(e?.message).slice(0, 200)) } })