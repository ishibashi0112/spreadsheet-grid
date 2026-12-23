import { render } from '@solidjs/web'
import { Match, Switch } from 'solid-js'
import { InventoryTable } from './App'
import { AsyncTable } from './AsyncTable'
import { EditorsTable } from './EditorsTable'
import './index.css'

const page = new URLSearchParams(location.search).get('page') ?? 'inventory'

render(
  () => (
    <Switch>
      <Match when={page === 'async'}>
        <AsyncTable />
      </Match>
      <Match when={page === 'editors'}>
        <EditorsTable />
      </Match>
      <Match when={page === 'both'}>
        <div style={{ display: 'grid', 'grid-template-rows': 'minmax(0, 1fr) minmax(0, 1fr)', height: '100%' }}>
          <InventoryTable />
          <AsyncTable />
        </div>
      </Match>
      <Match when={true}>
        <InventoryTable />
      </Match>
    </Switch>
  ),
  document.getElementById('root')!,
)