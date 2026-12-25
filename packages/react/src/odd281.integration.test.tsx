// @vitest-environment jsdom
// 追加(2.8.1): 変わった値・変わった行を渡しても、操作で画面が落ちないことのテストです(2.8.0 の総点検 A1-02 / A1-03)。
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { createRef, useState } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { GridColumn, SpreadsheetGridHandle, SpreadsheetGridProps } from './index';
import { SpreadsheetGrid } from './SpreadsheetGrid';
import { installJsdomLayoutStubs } from './testing';

type Row = { id: string; a: unknown; b: unknown; n: unknown; s: unknown };
const noText = (): unknown => Object.create(null) as unknown;
const throwing = (): unknown => ({
  toString() {
    throw new Error('文字にできません');
  },
});
const columns: GridColumn<Row>[] = [
  { key: 'a', title: 'A', width: 100, filterType: 'textSet' },
  { key: 'b', title: 'B', width: 100, filterType: 'text' },
  { key: 'n', title: 'N', width: 100, editor: { type: 'number' }, filterType: 'numberSet', aggFunc: 'sum' },
  { key: 's', title: 'S', width: 100, editor: { type: 'select', options: [{ value: 'x', label: 'x' }, { value: 'y', label: 'y' }] }, filterType: 'set' },
];
const base = (): Row[] =>
  Array.from({ length: 8 }, (_, index) => ({ id: String(index), a: `a${index}`, b: `b${index}`, n: index, s: index % 2 ? 'x' : 'y' }));

beforeAll(() => {
  installJsdomLayoutStubs({ width: 1200, height: 600 });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const mount = (initial: Row[], props: Partial<SpreadsheetGridProps<Row>> = {}) => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
  const ref = createRef<SpreadsheetGridHandle<Row>>();
  const state = { rows: initial };
  const App = () => {
    const [rows, setRows] = useState(initial);
    state.rows = rows;
    return (
      <SpreadsheetGrid<Row>
        ref={ref}
        rows={rows}
        columns={columns}
        rowKeyGetter={(row, index) => row?.id ?? `n${index}`}
        height={500}
        onRowsChange={setRows}
        enableContextMenu="standard"
        find={{ replace: true }}
        fillHandle
        {...props}
      />
    );
  };
  render(<App />);
  const run = <R,>(fn: (grid: SpreadsheetGridHandle<Row>) => R): R => {
    let result: R | undefined;
    act(() => {
      result = fn(ref.current as SpreadsheetGridHandle<Row>);
    });
    return result as R;
  };
  return { state, run, errors };
};

const shell = () => document.querySelector<HTMLElement>('.ssg-shell') as HTMLElement;
const operations = async (grid: ReturnType<typeof mount>) => {
  const { run } = grid;
  run((g) => g.selectRange({ start: { row: 0, col: 0 }, end: { row: 7, col: 3 } }));
  const data = { text: '', setData: (_: string, text: string) => (data.text = text), getData: () => 'z', types: ['text/plain'] };
  fireEvent.copy(shell(), { clipboardData: data });
  for (const key of ['a', 'b', 'n', 's']) {
    run((g) => g.applyState({ sort: [{ key, direction: 'asc' }] } as never));
    run((g) => g.applyState({ sort: [{ key, direction: 'desc' }] } as never));
  }
  run((g) => g.applyState({ sort: [] } as never));
  for (const columnFilters of [
    { a: { kind: 'textSet', condition: { mode: 'contains', value: 'a' } } },
    { b: { kind: 'text', value: 'b' } },
    { n: { kind: 'number', raw: '>1', parsed: { mode: 'comparison', operator: '>', value: 1 } } },
    { s: { kind: 'set', values: ['x'] } },
    {},
  ]) {
    run((g) => g.applyState({ filters: { columnFilters } } as never));
  }
  run((g) => g.applyState({ filters: { globalText: 'a1' } } as never));
  run((g) => g.applyState({ filters: { globalText: '' } } as never));
  run((g) => g.getExportData());
  run((g) => g.openFind({ query: 'a', replace: true }));
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
  await act(async () => {
    await (grid as unknown as { run: (fn: (g: SpreadsheetGridHandle<Row>) => unknown) => Promise<unknown> }).run((g) => g.replaceAll('c'));
  });
  run((g) => g.closeFind());
  for (const col of [0, 1, 2, 3]) {
    run((g) => g.selectCell(2, col));
    fireEvent.contextMenu(shell(), { clientX: 10, clientY: 10 });
    fireEvent.keyDown(shell(), { key: 'F10', shiftKey: true });
    fireEvent.keyDown(document.activeElement ?? shell(), { key: 'Escape' });
    fireEvent.keyDown(shell(), { key: 'F2' });
    fireEvent.keyDown(document.activeElement ?? shell(), { key: 'Escape' });
  }
  run((g) => g.selectRange({ start: { row: 0, col: 0 }, end: { row: 7, col: 0 } }));
  fireEvent.keyDown(shell(), { key: 'd', ctrlKey: true });
  fireEvent.paste(shell(), { clipboardData: data });
  fireEvent.keyDown(shell(), { key: 'Delete' });
  fireEvent.keyDown(shell(), { key: 'z', ctrlKey: true });
};

const plain: Partial<SpreadsheetGridProps<Row>> = {};
const modes: [string, Partial<SpreadsheetGridProps<Row>>][] = [
  ['ふつうの表', plain],
  ['変更の追跡', { trackChanges: { rows: true }, highlightChanges: true }],
  ['合計行・入力行', { totalRow: true, newRow: true } as Partial<SpreadsheetGridProps<Row>>],
  ['行のグループ', { columns: columns.map((column) => (column.key === 's' ? { ...column, rowGroup: true } : column)) }],
  ['結合・条件付き書式', {
    columns: columns.map((column) =>
      column.key === 'n' ? { ...column, conditionalFormat: { type: 'dataBar' } } : { ...column, spanRows: true },
    ) as GridColumn<Row>[],
  }],
  ['ページ送り・行ごとの高さ', { pagination: true, getRowHeight: () => 40 }],
];

describe('変わった値と行', () => {
  it.each(modes)('文字にできないオブジェクトの値で落ちない(A1-02): %s', async (_name, props) => {
    const rows = base();
    rows[2] = { id: '2', a: noText(), b: noText(), n: noText(), s: noText() };
    rows[5] = { id: '5', a: throwing(), b: throwing(), n: throwing(), s: throwing() };
    const grid = mount(rows, props);
    await operations(grid);
    expect(document.querySelector('.ssg-root')).not.toBeNull();
    expect(grid.errors.mock.calls.map((call) => String(call[0]))).toEqual([]);
  });

  it.each(modes)('rows の中の null の行で落ちない(A1-03): %s', async (_name, props) => {
    const rows = base();
    rows[2] = null as unknown as Row;
    rows[6] = undefined as unknown as Row;
    const grid = mount(rows, props);
    await operations(grid);
    expect(document.querySelector('.ssg-root')).not.toBeNull();
    expect(grid.errors.mock.calls.map((call) => String(call[0]))).toEqual([]);
  });

  // 比べる相手(ふつうの値の表で同じ操作をしても、console.error が出ない = 上の検査が操作のせいで落ちない)。
  it.each(modes)('ふつうの値: %s', async (_name, props) => {
    const grid = mount(base(), props);
    await operations(grid);
    expect(grid.errors.mock.calls.map((call) => String(call[0]))).toEqual([]);
  });

  it.each(modes)('数でない番号・小数の番号のセルを選んでも、表の中のセルを選ぶ(FX-1): %s', (_name, props) => {
    const grid = mount(base(), props);
    grid.run((g) => g.selectCell(Number.NaN, 1));
    expect(grid.run((g) => g.getSelection())).toMatchObject({ type: 'cell' });
    expect(grid.run((g) => g.getActiveCell())?.row).toBeGreaterThanOrEqual(0);
    grid.run((g) => g.selectRange({ start: { row: 1.5, col: Number.NaN }, end: { row: Number.NaN, col: Number.POSITIVE_INFINITY } }));
    grid.run((g) => g.setActiveCell({ row: 2.9, col: Number.NaN }));
    expect(Number.isInteger(grid.run((g) => g.getActiveCell())?.row)).toBe(true);
    expect(Number.isInteger(grid.run((g) => g.getActiveCell())?.col)).toBe(true);
    expect(grid.errors.mock.calls.map((call) => String(call[0]))).toEqual([]);
  });
});