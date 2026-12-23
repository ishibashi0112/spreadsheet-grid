import { createSignal } from 'solid-js'
import { SpreadsheetGrid, type GridColumn } from '@ishibashi0112/spreadsheet-grid-solid'
import '@ishibashi0112/spreadsheet-grid-solid/style.css'
import { Choose } from './guide/Choose'
import { ByName } from './guide/ByName'
import { displayColumns } from './guide/Fragments'
import { Plain, Select, Store, StoreSelect } from './Projects'
import { TASKS, common, expose, type Task } from './support'

const displayOnly: GridColumn<Task>[] = [{ key: 'title', title: 'Title', width: 160 }, ...displayColumns]
function Display() {
  const [rows, setRows] = createSignal<Task[]>(TASKS)
  expose({ rows })
  return (
    <SpreadsheetGrid
      ref={(grid) => expose({ grid: grid as never })}
      rows={rows()}
      onRowsChange={setRows}
      columns={displayOnly}
      rowKeyGetter={(row) => row.id}
      {...common()}
    />
  )
}

const views = { choose: Choose, name: ByName, display: Display, plain: Plain, select: Select, store: Store, storeselect: StoreSelect }
export function App() {
  const view = (location.hash.slice(1) || 'choose') as keyof typeof views
  const View = views[view]
  return (
    <div class="app">
      <h1>Projects — {view}</h1>
      <nav>{Object.keys(views).map((name) => <a href={`#${name}`} onClick={() => setTimeout(() => location.reload())}>{name} </a>)}</nav>
      <View />
      <input id="outside" aria-label="outside" />
    </div>
  )
}
