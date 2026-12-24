// 大きさの差し引き用: グリッドを使わない Solid だけのページ
import { createSignal } from 'solid-js'
import { render } from '@solidjs/web'

function Hello() {
  const [n, setN] = createSignal(0)
  return <button onClick={() => setN((v) => v + 1)}>{n()}</button>
}
render(() => <Hello />, document.getElementById('root')!)