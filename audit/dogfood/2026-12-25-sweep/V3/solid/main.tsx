import { Show, createSignal, onSettled } from 'solid-js';
import { render } from '@solidjs/web';
import { SpreadsheetGrid } from '@ishibashi0112/spreadsheet-grid-solid';
import '@ishibashi0112/spreadsheet-grid/style.css';
import { buildColumns, cfg, commonProps, initialRowsCached, install, type Host, type Row } from '../shared';

function App() {
  let handle: any = null;
  const firstColumns = buildColumns(); const firstNotes = cfg.notes ? [{ rowKey: 2, columnKey: 'name', text: 'めも' }] : [];
  const [rows, setRows] = createSignal<Row[]>(initialRowsCached());
  const [columns, setColumns] = createSignal<any[]>(firstColumns);
  const [notes, setNotes] = createSignal<any[]>(firstNotes);
  const [patch, setPatch] = createSignal<Record<string, any>>({});
  const [mounted, setMounted] = createSignal(true);
  const s: any = { rows: initialRowsCached(), columns: null, notes: null, props: {} };
  s.columns = firstColumns; s.notes = firstNotes;
  const host: Host = {
    getRows: () => s.rows, setRows: (n) => { s.rows = n; setRows(() => n); },
    getColumns: () => s.columns, setColumns: (n) => { s.columns = n; setColumns(() => n); },
    getNotes: () => s.notes, setNotes: (n) => { s.notes = n; setNotes(() => n); },
    setProps: (x) => { s.props = { ...s.props, ...x }; const p = s.props; setPatch(() => p); }, getProps: () => ({ ...s.base, ...s.props }),
    mount: (on) => { setMounted(on); }, grid: () => handle,
  };
  const base = commonProps(host);
  s.base = base;
  onSettled(() => { install(host); });
  return (
    <Show when={mounted()}>
      <SpreadsheetGrid<Row> ref={(h: any) => { handle = h; }} rows={rows()} columns={columns()} {...(cfg.notes ? { get cellNotes() { return notes(); } } : {})} {...(base as any)} {...patch()} />
    </Show>
  );
}
render(() => <App />, document.getElementById('root')!);