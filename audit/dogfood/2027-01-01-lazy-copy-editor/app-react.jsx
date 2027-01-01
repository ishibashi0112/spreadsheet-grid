import { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { SpreadsheetGrid } from '@ishibashi0112/spreadsheet-grid/lazy';
import { gridProps, makeRows, newRow } from './data.js';

function App() {
  const [rows, setRows] = useState(() => makeRows(200));
  const [memo, setMemo] = useState('');
  const ref = useRef(null);
  window.app = { rows, handle: () => ref.current, prepend: () => setRows((prev) => [newRow(), ...prev]) };
  return (
    <section>
      <input id="memo" aria-label="伝票のメモ" value={memo} onChange={(event) => setMemo(event.target.value)} />
      <SpreadsheetGrid
        ref={ref}
        rows={rows}
        onRowsChange={setRows}
        onFeatureLoadError={(event) => (window.loadErrors ??= []).push(event)}
        {...gridProps}
      />
    </section>
  );
}
createRoot(document.getElementById('root')).render(<App />);