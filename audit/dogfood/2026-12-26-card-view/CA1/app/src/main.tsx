import { createRoot } from 'react-dom/client'
import { MantineProvider } from '@mantine/core'
import '@mantine/core/styles.css'
import '@ishibashi0112/spreadsheet-grid/style.css'
import '@ishibashi0112/spreadsheet-grid/themes/mantine.css'
import './app.css'
import { App } from './Stocktake'

const q = new URLSearchParams(location.search)
const mod = q.get('entry') === 'lazy' ? await import('@ishibashi0112/spreadsheet-grid/lazy') : await import('@ishibashi0112/spreadsheet-grid')
createRoot(document.getElementById('root')!).render(
  <MantineProvider defaultColorScheme={q.get('dark') === '1' ? 'dark' : 'light'}>
    <App Grid={mod.SpreadsheetGrid} />
  </MantineProvider>,
)