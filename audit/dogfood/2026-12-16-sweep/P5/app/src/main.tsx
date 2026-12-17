import { render } from '@solidjs/web'
import { Match, Show, Switch, createSignal } from 'solid-js'
import { StockScreen } from './StockScreen'
import { OrdersScreen } from './OrdersScreen'
import { ArrivalsScreen } from './ArrivalsScreen'
import { expose } from './debug'
import { DiagScreen } from './DiagScreen'
import '@ishibashi0112/spreadsheet-grid-solid/style.css'
import './index.css'

function App() {
  const [route, setRoute] = createSignal(location.hash.slice(1) || 'stock')
  window.addEventListener('hashchange', () => setRoute(location.hash.slice(1) || 'stock'))
  const [mounted, setMounted] = createSignal(true)
  expose('app', { setRoute, setMounted, mounted })
  return (
    <div class="app">
      <nav class="nav">
        <a href="#stock">在庫一覧</a>
        <a href="#orders">発注明細</a>
        <a href="#arrivals">入荷予定</a>
        <a href="#arrivals-latest">入荷予定(latest)</a>
        <a href="#mount">マウント試験</a>
      </nav>
      <Switch>
        <Match when={route() === 'stock'}>
          <StockScreen />
        </Match>
        <Match when={route() === 'orders'}>
          <OrdersScreen />
        </Match>
        <Match when={route() === 'arrivals'}>
          <ArrivalsScreen mode="plain" />
        </Match>
        <Match when={route() === 'arrivals-latest'}>
          <ArrivalsScreen mode="latest" />
        </Match>
        <Match when={route() === 'arrivals-nl'}>
          <ArrivalsScreen mode="plain" noLoading />
        </Match>
        <Match when={route() === 'arrivals-latest-nl'}>
          <ArrivalsScreen mode="latest" noLoading />
        </Match>
        <Match when={route() === 'diag'}>
          <DiagScreen />
        </Match>
        <Match when={route() === 'mount'}>
          <div class="screen">
            <button type="button" data-testid="toggle" onClick={() => setMounted((m) => !m)}>
              切り替え
            </button>
            <Show when={mounted()}>
              <StockScreen />
            </Show>
          </div>
        </Match>
      </Switch>
    </div>
  )
}

render(() => <App />, document.getElementById('root')!)
