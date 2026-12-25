import { createSignal, Match, Switch } from 'solid-js'
import { SpreadsheetGrid } from '@ishibashi0112/spreadsheet-grid-solid'
import { SpreadsheetGrid as LazyGrid } from '@ishibashi0112/spreadsheet-grid-solid/lazy'
import '@ishibashi0112/spreadsheet-grid-solid/style.css'
import { SalesSheet } from './SalesSheet'
import { ShiftSheet } from './ShiftSheet'
import { opts, probe } from './opts'

export function App() {
  const [tab, setTab] = createSignal(opts.tab)
  const [touch, setTouch] = createSignal(opts.touch)
  const [rtl, setRtl] = createSignal(opts.rtl)
  probe.setTouch = setTouch
  probe.setTab = setTab
  const tabs = [
    ['shift', '勤務表'],
    ['sales', '売上'],
    ['lazy', '勤務表(軽い版)'],
    ['lazySales', '売上(軽い版)'],
  ] as const
  return (
    <div class="app">
      <header class="head">
        <h1>店長ノート</h1>
        <label>
          <input type="checkbox" checked={touch()} onChange={(e) => setTouch(e.currentTarget.checked)} /> 指
        </label>
        <label>
          <input type="checkbox" checked={rtl()} onChange={(e) => setRtl(e.currentTarget.checked)} /> 右から
        </label>
      </header>
      <nav class="tabs">
        {tabs.map(([key, label]) => (
          <button type="button" data-tab={key} aria-pressed={tab() === key ? 'true' : 'false'} onClick={() => setTab(key)}>
            {label}
          </button>
        ))}
      </nav>
      <Switch>
        <Match when={tab() === 'shift'}>
          <ShiftSheet Grid={SpreadsheetGrid} touch={touch()} rtl={rtl()} theme={opts.theme} />
        </Match>
        <Match when={tab() === 'sales'}>
          <SalesSheet Grid={SpreadsheetGrid} touch={touch()} theme={opts.theme} />
        </Match>
        <Match when={tab() === 'lazy'}>
          <ShiftSheet Grid={LazyGrid as unknown as typeof SpreadsheetGrid} touch={touch()} rtl={rtl()} theme={opts.theme} />
        </Match>
        <Match when={tab() === 'lazySales'}>
          <SalesSheet Grid={LazyGrid as unknown as typeof SpreadsheetGrid} touch={touch()} theme={opts.theme} />
        </Match>
      </Switch>
    </div>
  )
}
