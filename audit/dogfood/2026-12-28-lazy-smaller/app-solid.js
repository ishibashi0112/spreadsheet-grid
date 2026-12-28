// Solid 版。JSX コンパイラを通さず createComponent で書く(props は getter)。
import { createSignal } from 'solid-js';
import { createComponent, render } from '@solidjs/web';
import { SpreadsheetGrid } from '@ishibashi0112/spreadsheet-grid-solid/lazy';
import { makeColumns, makeRows, scene, sceneProps } from './data.js';

const mount = (id, label) => {
  const host = document.createElement('section');
  host.id = id;
  document.getElementById('root').append(host);
  render(() => {
    const [rows, setRows] = createSignal(makeRows(1000, label));
    const [columns, setColumns] = createSignal(makeColumns());
    let grid = null;
    (window.app ??= {})[id] = {
      get rows() { return rows(); },
      get columns() { return columns(); },
      handle: () => grid,
    };
    return createComponent(SpreadsheetGrid, {
      ref: (handle) => { grid = handle; },
      get rows() { return rows(); },
      get columns() { return columns(); },
      onRowsChange: (next) => setRows(() => next),
      onColumnsChange: (next) => setColumns(() => next),
      rowKeyGetter: (row) => row.id,
      height: 300,
      onFeatureLoadError: (event) => (window.loadErrors ??= []).push(event),
      ...sceneProps,
    });
  }, host);
};
mount('a', '品目');
if (scene === 'two') mount('b', '部品');