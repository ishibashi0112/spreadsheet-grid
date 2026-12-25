import { Show, createSignal } from 'solid-js';
import { render } from '@solidjs/web';
import { SpreadsheetGrid } from '@ishibashi0112/spreadsheet-grid-solid';
import '@ishibashi0112/spreadsheet-grid/style.css';
import { S, baseProps, cols as makeCols, makeSource, type Row } from '../ssrm-shared';
function App() {
  let handle: any = null; const [p, setP] = createSignal<any>({}); const [on, setOn] = createSignal(true); const [ds, setDs] = createSignal<any>(makeSource()); const [cols, setCols] = createSignal<any[]>(makeCols()); let o: any = {};
  Object.assign(S, { grid: () => handle, setProps: (x: any) => { o = { ...o, ...x }; const n = o; setP(() => n); }, mount: (v: boolean) => setOn(v), setCols: (c: any) => setCols(() => c), newSource: () => { const n = makeSource(); setDs(() => n); } });
  return <Show when={on()}><SpreadsheetGrid<Row> ref={(h: any) => { handle = h; }} dataSource={ds()} columns={cols()} {...baseProps} {...p()} /></Show>;
}
render(() => <App />, document.getElementById('root')!); (window as any).__ready = true;