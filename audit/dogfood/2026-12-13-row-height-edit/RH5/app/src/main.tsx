import { render } from '@solidjs/web'
import { App } from './App'
import { PlainApp } from './PlainApp'
import './index.css'

const plain = new URLSearchParams(location.search).has('plain')
render(() => (plain ? <PlainApp /> : <App />), document.getElementById('root')!)
