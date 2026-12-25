// @vitest-environment jsdom
// 追加(2.9.0): 2.8.0 の総点検(docs/audits/2026-12-25-sweep/)の軽い所見と「より良くできる所」の回帰テストです(所見の ID をテストの名前に書く)。
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { createRef, useState } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GridColumn, SpreadsheetGridHandle, SpreadsheetGridProps } from './index';
import { SpreadsheetGrid } from './SpreadsheetGrid';
import { installJsdomLayoutStubs } from './testing';

type Row = { id: string; g: string; a: unknown; b: unknown };
const columns: GridColumn<Row>[] = [
  { key: 'a', title: 'A', width: 100 },
  { key: 'b', title: 'B', width: 100 },
];

beforeAll(() => {
  installJsdomLayoutStubs({ width: 1200, height: 600 });
});
beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const mount = (initial: Row[], props: Partial<SpreadsheetGridProps<Row>> = {}) => {
  const ref = createRef<SpreadsheetGridHandle<Row>>();
  const state = { rows: initial, refuse: false, calls: 0 };
  const setter: { current: (next: (rows: Row[]) => Row[]) => void } = { current: () => {} };
  const App = () => {
    const [rows, setRows] = useState(initial);
    state.rows = rows;
    setter.current = setRows;
    return (
      <SpreadsheetGrid<Row>
        ref={ref}
        rows={rows}
        columns={columns}
        rowKeyGetter={(row) => row.id}
        height={500}
        onRowsChange={(next) => {
          state.calls += 1;
          if (!state.refuse) {
            setRows(next);
          }
        }}
        {...props}
      />
    );
  };
  const view = render(<App />);
  const run = <R,>(fn: (grid: SpreadsheetGridHandle<Row>) => R): R => {
    let result: R | undefined;
    act(() => {
      result = fn(ref.current as SpreadsheetGridHandle<Row>);
    });
    return result as R;
  };
  return { state, run, view, ref, set: (next: (rows: Row[]) => Row[]) => setter.current(next) };
};
const rowsOf = (count = 9): Row[] =>
  Array.from({ length: count }, (_, index) => ({
    id: String(index + 1),
    g: index < 4 ? '東' : '西',
    a: `a${index + 1}`,
    b: `b${index + 1}`,
  }));
const cellOf = (text: string) =>
  Array.from(document.querySelectorAll<HTMLElement>('.ssg-body-cell')).find((el) => el.textContent === text) as HTMLElement;

const wait = (ms: number) => act(async () => { await new Promise((resolve) => setTimeout(resolve, ms)); });

describe('2.8.0 の総点検の軽い所見', () => {
  it('V1-11: 確定で絞り込みから外れて 0 行になっても、無い行を選ばない', async () => {
    const { run, ref } = mount(rowsOf(1), {
      columns: [{ key: 'a', title: 'A', width: 100, filterType: 'text' }],
      initialState: { filters: { globalText: '', columnFilters: { a: { kind: 'text', value: 'a1' } } } },
    });
    run((grid) => grid.setActiveCell({ row: 0, col: 0 }));
    act(() => void fireEvent.doubleClick(cellOf('a1')));
    const input = document.querySelector('.ssg-cell-editor-input') as HTMLInputElement;
    expect(input).not.toBeNull();
    fireEvent.change(input, { target: { value: 'x' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await wait(60);
    expect(document.querySelectorAll('.ssg-body-row').length).toBe(0);
    expect(ref.current?.getSelectedRows().length).toBe(0);
    expect(document.querySelector('[data-ssg-has-active-cell]')).toBeNull();
  });

  it('A1-06: setValue が行を返さなければ書き込まず、表は壊れない', async () => {
    const { state, run } = mount(rowsOf(3), {
      columns: [{ key: 'a', title: 'A', width: 100, setValue: (() => undefined) as never }],
    });
    run((grid) => grid.setCellValues([{ rowKey: '1', columnKey: 'a', value: 'x' }]));
    await wait(0);
    expect(state.rows.every((row) => typeof row === 'object')).toBe(true);
    expect(state.rows[0].a).toBe('a1');
    expect(document.querySelectorAll('.ssg-body-row').length).toBeGreaterThan(0);
  });

  it('A1-11: 候補の関数が何も返さなくても、select は空の一覧で開く', () => {
    const { run } = mount(rowsOf(2), {
      columns: [{ key: 'a', title: 'A', width: 100, editor: { type: 'select', options: (() => undefined) as never } }],
    });
    run((grid) => grid.setActiveCell({ row: 0, col: 0 }));
    expect(() => run((grid) => grid.startEditing())).not.toThrow();
    expect(document.querySelector('[role="listbox"]')).not.toBeNull();
  });

  it('V4-05: 中に置いた別の表への貼り付けとキーに、外の表は反応しない', async () => {
    const inner = vi.fn();
    const { state, run, view } = mount(rowsOf(2), {
      rowHeight: 200,
      columns: [
        columns[0],
        {
          key: 'b',
          title: 'B',
          width: 400,
          renderCell: ({ rowIndex }) =>
            rowIndex === 0 ? (
              <div id="inner">
                <SpreadsheetGrid<Row> rows={rowsOf(1)} columns={columns} rowKeyGetter={(row) => row.id} height={100} onRowsChange={inner} />
              </div>
            ) : null,
        },
      ],
    });
    run((grid) => grid.setActiveCell({ row: 0, col: 0 }));
    const target = view.container.querySelector('#inner .ssg-shell') as HTMLElement;
    fireEvent.keyDown(target, { key: 'Delete' });
    fireEvent.paste(target, { clipboardData: { getData: () => 'zzz', types: ['text/plain'] } });
    await wait(0);
    expect(state.rows[0].a).toBe('a1');
    expect(state.calls).toBe(0);
  });
});