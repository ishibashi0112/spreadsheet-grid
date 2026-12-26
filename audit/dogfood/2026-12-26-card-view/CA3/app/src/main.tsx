import { render } from '@solidjs/web'
import { App } from './App'
import '@ishibashi0112/spreadsheet-grid-solid/style.css'
import './index.css'
if (new URLSearchParams(location.search).get('css') === '1') document.documentElement.classList.add('app-css')
if (new URLSearchParams(location.search).get('css') === '2') void import('./plain.css')
// 入口を URL で選ぶ: 全部入り / lazy
const load = new URLSearchParams(location.search).get('entry') === 'lazy' ? import('@ishibashi0112/spreadsheet-grid-solid/lazy') : import('@ishibashi0112/spreadsheet-grid-solid')
void load.then((m) => render(() => <App Grid={m.SpreadsheetGrid as any} />, document.getElementById('root')!))