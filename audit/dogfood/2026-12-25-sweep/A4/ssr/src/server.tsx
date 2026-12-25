import { generateHydrationScript, renderToString, renderToStream } from '@solidjs/web'
import { App } from './App'
export const head = () => generateHydrationScript()
export const str = (q: string) => renderToString(() => <App q={q} />)
export const stream = (q: string) => renderToStream(() => <App q={q} />)