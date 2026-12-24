import { generateHydrationScript, renderToString } from '@solidjs/web'
import { App } from './App'
export function render(mode: string) { return { head: generateHydrationScript(), html: renderToString(() => <App mode={mode} />) } }
