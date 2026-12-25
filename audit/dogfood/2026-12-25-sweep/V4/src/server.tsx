import { renderToString } from 'react-dom/server'
import { App, names } from './ssrapp'
export const all = () => Object.fromEntries(names.map((s) => { try { return [s, renderToString(<App s={s} />)] } catch (e: any) { return [s, 'ERR ' + e.message] } }))