import { hydrate } from '@solidjs/web'
import { App } from './App'
;(window as any).dispose = hydrate(() => <App q={location.search.slice(1)} />, document.getElementById('app')!); (window as any).hyd = true