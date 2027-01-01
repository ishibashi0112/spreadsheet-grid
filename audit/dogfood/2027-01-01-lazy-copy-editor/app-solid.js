// Solid 版。JSX コンパイラを通さず createComponent で書く(props は getter)。
import { createSignal } from 'solid-js';
import { createComponent, render } from '@solidjs/web';
import { SpreadsheetGrid } from '@ishibashi0112/spreadsheet-grid-solid/lazy';
import { gridProps, makeRows, newRow } from './data.js';

const root = document.getElementById('root');
const memo = Object.assign(document.createElement('input'), { id: 'memo' });
const host = document.createElement('section');
root.append(memo, host);
render(() => {
  const [rows, setRows] = createSignal(makeRows(200));
  let grid = null;
  window.app = {
    get rows() { return rows(); },
    handle: () => grid,
    prepend: () => setRows((prev) => [newRow(), ...prev]),
  };
  return createComponent(SpreadsheetGrid, {
    ref: (handle) => { grid = handle; },
    get rows() { return rows(); },
    onRowsChange: (next) => setRows(() => next),
    onFeatureLoadError: (event) => (window.loadErrors ??= []).push(event),
    ...gridProps,
  });
}, host);