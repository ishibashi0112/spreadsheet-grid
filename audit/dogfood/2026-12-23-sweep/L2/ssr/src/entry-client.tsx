import { hydrate } from '@solidjs/web'
import { App } from './App'
hydrate(() => <App mode={location.search} />, document.getElementById('app')!)
