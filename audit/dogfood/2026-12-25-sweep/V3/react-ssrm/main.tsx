import { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { SpreadsheetGrid } from '@ishibashi0112/spreadsheet-grid';
import '@ishibashi0112/spreadsheet-grid/style.css';
import { S, baseProps, cols as makeCols, makeSource, type Row } from '../ssrm-shared';
function App() {
  const ref = useRef<any>(null); const [p, setP] = useState<any>({}); const [on, setOn] = useState(true); const [ds, setDs] = useState(makeSource); const [cols, setCols] = useState<any[]>(makeCols);
  Object.assign(S, { grid: () => ref.current, setProps: (x: any) => setP((o: any) => ({ ...o, ...x })), mount: setOn, setCols, newSource: () => setDs(makeSource()) });
  return on ? <SpreadsheetGrid<Row> ref={ref} dataSource={ds as any} columns={cols} {...baseProps} {...p} /> : null;
}
createRoot(document.getElementById('root')!).render(<App />); (window as any).__ready = true;