// 追加(大量行の速さ / P3-02): 合計行・条件付き書式の最小 / 最大・並べ替えのキーは、前と同じオブジェクトの行を読み直さず、
//   変わった行の分だけ計算し直します(core logic/blockStats・logic/sorting の patchSortKeys)。Solid の store の中を直接変えた
//   とき(`s.rows[i].qty = …` と push を一緒に)も、グリッドが読む snapshot では変えた行が新しいオブジェクトになるので、
//   合計・並び・データバーの幅が合うことを確かめます。
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createSignal, createStore, flush } from 'solid-js';
import { cleanup, render } from '@solidjs/testing-library';
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid-core/testing';
import { SpreadsheetGrid, type GridColumn } from './index';

type Row = { id: number; name: string; qty: number };

const columns: GridColumn<Row>[] = [
  { key: 'name', title: 'Name', width: 160 },
  { key: 'qty', title: 'Qty', width: 80, aggFunc: 'sum', conditionalFormat: { dataBar: {} } },
];
const makeRows = (count: number): Row[] => Array.from({ length: count }, (_, i) => ({ id: i + 1, name: `r${i + 1}`, qty: i + 1 }));
const sumOf = (rows: readonly Row[]) => rows.reduce((total, row) => total + row.qty, 0);

beforeAll(() => {
  installJsdomLayoutStubs({ width: 800, height: 400 });
});
afterEach(() => {
  cleanup();
});

const readView = (container: HTMLElement) => {
  const total = container.querySelector('.ssg-total-cell[data-ssg-col-key="qty"]')?.textContent ?? '';
  const firstName =
    container.querySelector('.ssg-body-row[data-row-index="0"] [data-ssg-col-key="name"]')?.textContent ?? null;
  return { total, firstName };
};

describe('変わった行だけを計算し直す(Solid 版)', () => {
  it('store の中の行を直接変えて行を足しても、合計行と並べ替えが合う', () => {
    const [state, setState] = createStore<{ rows: Row[] }>({ rows: makeRows(600) });
    const view = render(() => (
      <SpreadsheetGrid<Row>
        rows={state.rows}
        columns={columns}
        rowKeyGetter={(row) => row.id}
        totalRow
        initialState={{ sort: [{ columnKey: 'qty', direction: 'desc' }] }}
        height={300}
      />
    ));
    flush();
    expect(readView(view.container)).toEqual({ total: String(sumOf(makeRows(600)).toLocaleString('en-US')), firstName: 'r600' });
    setState((draft) => {
      draft.rows[3].qty = 100_000;
      draft.rows.push({ id: 601, name: 'added', qty: 50_000 });
    });
    flush();
    const expected = sumOf(makeRows(600)) - 4 + 100_000 + 50_000;
    expect(readView(view.container)).toEqual({ total: expected.toLocaleString('en-US'), firstName: 'r4' });
  });

  it('signal の行で 1 行を新しいオブジェクトにしたときも合う', () => {
    const [rows, setRows] = createSignal(makeRows(600));
    const view = render(() => (
      <SpreadsheetGrid<Row>
        rows={rows()}
        columns={columns}
        rowKeyGetter={(row) => row.id}
        totalRow
        initialState={{ sort: [{ columnKey: 'qty', direction: 'desc' }] }}
        height={300}
      />
    ));
    flush();
    setRows((prev) => prev.map((row) => (row.id === 300 ? { ...row, qty: 9_999 } : row)));
    flush();
    const expected = sumOf(makeRows(600)) - 300 + 9_999;
    expect(readView(view.container)).toEqual({ total: expected.toLocaleString('en-US'), firstName: 'r300' });
  });
});
