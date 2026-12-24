import { useRef, useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import 'g270/style.css';
const v = new URLSearchParams(location.search).get('v') ?? '270';
const mods = { 202: () => import('g202'), 270: () => import('g270'), 260: () => import('g260') };
mods[v]().then(({ SpreadsheetGrid }) => {
  const columns = [
    { key: 'name', title: 'name', width: 160, editable: true, editor: { type: 'text' } },
    { key: 'qty', title: 'qty', width: 100, editable: true, editor: { type: 'number' } },
    { key: 'tags', title: 'tags', width: 160, editable: true, editor: { type: 'select', multiple: true, options: [{ value: 'a', label: 'a' }, { value: 'b', label: 'b' }] } },
    { key: 'who', title: 'who', width: 160, renderCell: ({ value }) => value?.name },
  ];
  const init = Array.from({ length: 12 }, (_, i) => ({ id: 'r' + i, name: 'n' + i, qty: i, tags: ['a'], who: { id: i, name: 'P' + i } }));
  const App = () => {
    const [rows, setRows] = useState(init); const ref = useRef(null);
    useEffect(() => { window.app = { rows: () => rows, setRows, grid: () => ref.current }; });
    return <SpreadsheetGrid ref={ref} rows={rows} columns={columns} rowKeyGetter={(r) => r.id} height={420} trackChanges={{ rows: true }}
      enableContextMenu="standard" onRowsChange={(next) => { if (window.refuse) return; setRows(next); }} />;
  };
  createRoot(document.querySelector('[id]')).render(<App />);
});
