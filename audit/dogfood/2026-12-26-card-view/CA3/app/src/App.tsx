import { createSignal, Show, untrack, type Component } from 'solid-js'
import { params } from './hooks'
import { InspectionScreen } from './InspectionScreen'
import { VisitScreen } from './VisitScreen'
import { ExtraScreen } from './ExtraScreen'

export function App(props: { Grid: Component<any> }) {
  const Grid = untrack(() => props.Grid)
  const [tab, setTab] = createSignal<'a' | 'b' | 'c'>((params.get('screen') as 'a') ?? 'a')
  const [dark, setDark] = createSignal(params.get('dark') === '1')
  return (
    <div class={dark() ? 'app dark' : 'app'}>
      <header class="titlebar">
        <h1>{tab() === 'a' ? '設備の点検' : '訪問の予定'}</h1>
        <nav>
          <button type="button" aria-current={tab() === 'a' ? 'page' : undefined} onClick={() => setTab('a')}>点検</button>
          <button type="button" aria-current={tab() === 'b' ? 'page' : undefined} onClick={() => setTab('b')}>訪問</button>
          <button type="button" aria-label="ダーク" onClick={() => setDark(!dark())}>◐</button>
        </nav>
      </header>
      <Show when={tab() === 'c'}>
        <ExtraScreen Grid={Grid} dark={dark()} />
      </Show>
      <Show when={tab() === 'b'}>
        <VisitScreen Grid={Grid} dark={dark()} />
      </Show>
      <Show when={tab() === 'a'}>
        <InspectionScreen Grid={Grid} dark={dark()} />
      </Show>
    </div>
  )
}