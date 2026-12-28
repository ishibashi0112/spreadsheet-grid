import { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { SpreadsheetGrid } from '@ishibashi0112/spreadsheet-grid/lazy';
import { makeColumns, makeRows, scene, sceneProps } from './data.js';

function Table({ id, label }) {
  const [rows, setRows] = useState(() => makeRows(1000, label));
  const [columns, setColumns] = useState(makeColumns);
  const ref = useRef(null);
  (window.app ??= {})[id] = { rows, columns, handle: () => ref.current };
  return (
    <section id={id}>
      <SpreadsheetGrid
        ref={ref}
        rows={rows}
        columns={columns}
        onRowsChange={setRows}
        onColumnsChange={setColumns}
        rowKeyGetter={(row) => row.id}
        height={300}
        onFeatureLoadError={(event) => (window.loadErrors ??= []).push(event)}
        {...sceneProps}
      />
    </section>
  );
}
createRoot(document.getElementById('root')).render(
  <>
    <Table id="a" label="品目" />
    {scene === 'two' ? <Table id="b" label="部品" /> : null}
  </>,
);