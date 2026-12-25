import { StrictMode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { SpreadsheetGrid } from '@ishibashi0112/spreadsheet-grid';
import '@ishibashi0112/spreadsheet-grid/style.css';
import { buildColumns, cfg, commonProps, initialRowsCached, install, type Host, type Row } from '../shared';

function App() {
  const ref = useRef<any>(null);
  const [rows, setRows] = useState<Row[]>(() => initialRowsCached());
  const [columns, setColumns] = useState<any[]>(() => buildColumns());
  const [notes, setNotes] = useState<any[]>(() => (cfg.notes ? [{ rowKey: 2, columnKey: 'name', text: 'めも' }] : []));
  const [patch, setPatch] = useState<Record<string, any>>({});
  const [mounted, setMounted] = useState(true);
  const live = useRef<any>({});
  // 最新の値は「渡した値」をすぐ読めるようにする(親が ref で持つアプリと同じ)。
  const [host] = useState<Host>(() => {
    const s = live.current;
    s.rows = rows; s.columns = columns; s.notes = notes; s.props = {};
    return {
      getRows: () => s.rows, setRows: (n) => { s.rows = n; setRows(n); },
      getColumns: () => s.columns, setColumns: (n) => { s.columns = n; setColumns(n); },
      getNotes: () => s.notes, setNotes: (n) => { s.notes = n; setNotes(n); },
      setProps: (x) => { s.props = { ...s.props, ...x }; setPatch(s.props); }, getProps: () => ({ ...s.base, ...s.props }),
      mount: (on) => setMounted(on), grid: () => ref.current,
    };
  });
  const base = useMemo(() => commonProps(host), [host]);
  live.current.base = base;
  useEffect(() => { install(host); }, [host]);
  const setRef = useCallback((h: any) => { ref.current = h; }, []);
  return mounted ? (
    <SpreadsheetGrid<Row> ref={setRef} rows={rows} columns={columns} {...(cfg.notes ? { cellNotes: notes } : {})} {...(base as any)} {...patch} />
  ) : null;
}
createRoot(document.getElementById('root')!).render(cfg.strict ? <StrictMode><App /></StrictMode> : <App />);