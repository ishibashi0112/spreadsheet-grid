// @vitest-environment jsdom
// 追加(2.9.0): 2.8.0 の総点検(docs/audits/2026-12-25-sweep/)の軽い所見と「より良くできる所」の回帰テストです(所見の ID をテストの名前に書く)。
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { createRef, useState } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetUsageWarnings } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/usageWarnings';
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

  it('V4-05: 中に置いた別の表を押しても、外の表は選択・編集・通知をしない', async () => {
    const onCellClick = vi.fn();
    const onCellDoubleClick = vi.fn();
    const onActiveCellChange = vi.fn();
    const { state, run, view } = mount(rowsOf(2), {
      rowHeight: 200,
      onCellClick,
      onCellDoubleClick,
      onActiveCellChange,
      columns: [
        columns[0],
        {
          key: 'b',
          title: 'B',
          width: 400,
          renderCell: ({ rowIndex }) =>
            rowIndex === 0 ? (
              <div id="inner">
                <SpreadsheetGrid<Row>
                  rows={rowsOf(1)}
                  columns={[columns[0], { key: 'b', title: 'B', width: 100, editable: true, editor: { type: 'select', options: [{ value: 'x', label: 'X' }] } }]}
                  onRowsChange={() => {}}
                  rowKeyGetter={(row) => row.id}
                  height={100}
                />
              </div>
            ) : null,
        },
      ],
    });
    run((grid) => grid.setActiveCell({ row: 1, col: 0 }));
    onActiveCellChange.mockClear();
    const cell = view.container.querySelector('#inner .ssg-body-cell') as HTMLElement;
    const press = (target: HTMLElement) => {
      fireEvent.pointerDown(target, { button: 0, pointerType: 'mouse', pointerId: 1 });
      fireEvent.pointerUp(target, { button: 0, pointerType: 'mouse', pointerId: 1 });
      fireEvent.click(target);
      fireEvent.doubleClick(target);
    };
    press(cell);
    expect(onActiveCellChange).not.toHaveBeenCalled();
    // 中の表の候補の一覧(body の下に出る)を押しても同じです。
    fireEvent.doubleClick(view.container.querySelector('#inner .ssg-body-cell[data-ssg-col-key="b"]') as HTMLElement);
    await wait(50);
    const option = document.querySelector('[role="option"]') as HTMLElement;
    expect(option).not.toBeNull();
    press(option);
    expect(onActiveCellChange).not.toHaveBeenCalled();
    expect(onCellClick).not.toHaveBeenCalled();
    expect(onCellDoubleClick).not.toHaveBeenCalled();
    expect(state.calls).toBe(0);
  });

  it('通知の中の例外で表は外れず、例外はブラウザへ渡る', async () => {
    const reported = vi.fn();
    vi.stubGlobal('reportError', reported);
    const boom = () => {
      throw new Error('通知の例外');
    };
    const { run } = mount(rowsOf(3), {
      columns: [{ key: 'a', title: 'A', width: 100, filterType: 'text' }],
      onStateChange: boom,
      onActiveCellChange: boom,
      onSortChange: boom,
      onFiltersChange: boom,
      onChangesChange: boom,
      trackChanges: true,
    });
    run((grid) => grid.setActiveCell({ row: 1, col: 0 }));
    run((grid) => grid.applyState({ sort: [{ columnKey: 'a', direction: 'desc' }] }));
    run((grid) => grid.setCellValues([{ rowKey: '1', columnKey: 'a', value: 'z' }]));
    await wait(0);
    expect(new Set(Array.from(document.querySelectorAll('.ssg-body-row')).map((el) => el.getAttribute('data-row-key'))).size).toBe(3);
    expect(reported.mock.calls.length).toBeGreaterThanOrEqual(4);
    // 外すときの通知(onChangesChange の 0 件)も同じ口を通ります。
    cleanup();
    vi.unstubAllGlobals();
  });

  it('A1-04: 行のキーの重なり・Promise を返す validate / canEditCell を開発時に 1 回だけ知らせる', async () => {
    resetUsageWarnings();
    const { run } = mount([...rowsOf(2), ...rowsOf(1)], {
      columns: [{ key: 'a', title: 'A', width: 100, validate: (async () => true) as never }],
      canEditCell: (async () => false) as never,
    });
    run((grid) => grid.setActiveCell({ row: 0, col: 0 }));
    await wait(0);
    const texts = vi.mocked(console.warn).mock.calls.map((call) => String(call[0]));
    for (const word of ['行のキーが重なっています', '`validate` が Promise', '`canEditCell` が Promise']) {
      expect(texts.filter((text) => text.includes(word)).length, word).toBe(1);
    }
  });

  it.each([
    ['rows が無い', { items: [] }],
    ['行の数が Infinity', { rows: rowsOf(3), totalRowCount: Infinity }],
    ['行の数が負', { rows: rowsOf(3), totalRowCount: -1 }],
  ])('形の違う応答(%s)は、骨組みのままにせず読み込みの失敗にする', async (_name, response) => {
    const onServerSideLoadError = vi.fn();
    mount([], {
      rowModelType: 'serverSide',
      dataSource: { getRows: async () => response as never },
      onServerSideLoadError,
    } as Partial<SpreadsheetGridProps<Row>>);
    await wait(300);
    expect(onServerSideLoadError).toHaveBeenCalled();
    expect(String(onServerSideLoadError.mock.calls[0][0])).toContain('totalRowCount');
  });

  it('0 件の応答の rows が null でも、読み込みの失敗にせず空の表にする', async () => {
    const onServerSideLoadError = vi.fn();
    mount([], {
      rowModelType: 'serverSide',
      dataSource: { getRows: async () => ({ rows: null, totalRowCount: 0 }) as never },
      onServerSideLoadError,
    } as Partial<SpreadsheetGridProps<Row>>);
    await wait(300);
    expect(onServerSideLoadError).not.toHaveBeenCalled();
    expect(document.querySelectorAll('.ssg-body-cell')).toHaveLength(0);
  });

  it('オブジェクトの列の行グループは、セルに出ている文字で分ける', () => {
    const rows = rowsOf(4).map((row, index) => ({ ...row, a: { id: index, name: index < 2 ? '田中' : '佐藤' } }));
    mount(rows, {
      columns: [
        {
          key: 'a',
          title: 'A',
          width: 100,
          rowGroup: true,
          valueFormatter: ({ value }) => (value as { name: string }).name,
        },
        columns[1],
      ],
    });
    const groups = Array.from(document.querySelectorAll('.ssg-group-cell'))
      .map((el) => el.textContent ?? '')
      .filter((text) => text !== '');
    expect(groups.length).toBe(2);
    expect(groups.join()).toContain('田中');
    expect(groups.join()).toContain('佐藤');
  });

  it('serverSide: activeCellFollows="row" は、取り直しで動いた行にアクティブセルが付いていく', async () => {
    const server = { rows: rowsOf(9) };
    const { run, ref } = mount([], {
      dataSource: { getRows: async ({ startIndex, endIndex }) => ({ rows: server.rows.slice(startIndex, endIndex), totalRowCount: server.rows.length }) },
      rowModelType: 'serverSide',
      activeCellFollows: 'row',
    } as Partial<SpreadsheetGridProps<Row>>);
    await wait(200);
    run((grid) => grid.setActiveCell({ row: 1, col: 0 }));
    const active = () => (ref.current?.getRow(ref.current.getRowKey(ref.current.getActiveCell()?.row ?? -1) as string) as Row | undefined)?.a;
    expect(active()).toBe('a2');
    server.rows = [...rowsOf(9)].reverse();
    run((grid) => grid.refreshServerSide());
    await wait(300);
    expect(active()).toBe('a2');
    expect(ref.current?.getViewRowIndex('2')).toBe(7);
    // 表から消えた行は待ち続けず、位置に残る。
    server.rows = server.rows.filter((row) => row.id !== '2');
    run((grid) => grid.refreshServerSide());
    await wait(300);
    expect(active()).toBe('a1');
  });

  it('打ちかけを書けずに編集が終わったら、セルの近くに案内を出す(何も打っていなければ出さない)', async () => {
    const notice = () => document.querySelector('.ssg-grid-notice')?.textContent ?? '';
    const start = (typed: string | null) => {
      const { run, set } = mount(rowsOf(3));
      run((grid) => grid.setActiveCell({ row: 1, col: 0 }));
      run((grid) => grid.startEditing());
      const input = document.querySelector('.ssg-cell-editor input, input.ssg-cell-editor') ?? document.querySelector('.ssg-root input');
      if (typed !== null) {
        fireEvent.change(input as Element, { target: { value: typed } });
      }
      return () => act(() => set((rows) => rows.filter((row) => row.id !== '2')));
    };
    start('打ちかけ')();
    await wait(60);
    expect(notice()).toContain('入力を取り消しました');
    cleanup();
    start(null)();
    await wait(60);
    expect(notice()).toBe('');
  });

  it('エディタの種類が替わって編集を取り消したときの案内は、打ちかけがあったときだけ出す', async () => {
    const notice = () => document.querySelector('.ssg-grid-notice')?.textContent ?? '';
    const change = async (typed: string | null) => {
      const { run, set } = mount(rowsOf(3), {
        columns: [
          {
            key: 'a',
            title: 'A',
            width: 100,
            editorForRow: (row) => (row.g === 'flag' ? { type: 'checkbox' } : { type: 'text' }),
          },
          columns[1],
        ],
      });
      run((grid) => grid.setActiveCell({ row: 1, col: 0 }));
      run((grid) => grid.startEditing());
      if (typed !== null) {
        fireEvent.change(document.querySelector('.ssg-cell-editor-input') as Element, { target: { value: typed } });
      }
      act(() => set((rows) => rows.map((row) => (row.id === '2' ? { ...row, g: 'flag' } : row))));
      expect(document.querySelector('.ssg-cell-editor-input')).toBeNull();
      await wait(60);
    };
    await change(null);
    expect(notice()).toBe('');
    cleanup();
    await change('打ちかけ');
    expect(notice()).toContain('入力を取り消しました');
  });
});