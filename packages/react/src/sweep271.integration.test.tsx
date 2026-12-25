// @vitest-environment jsdom
// 追加(2.7.1): 2.1〜2.7 の総点検(docs/audits/2026-12-23-sweep/)で見つけた不具合の回帰テストです(所見の ID をテストの名前に書く)。
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { createRef, useState } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GridCellNote, GridColumn, SpreadsheetGridHandle, SpreadsheetGridProps } from './index';
import { SpreadsheetGrid } from './SpreadsheetGrid';
import { installJsdomLayoutStubs } from './testing';

type Row = { id: string; a: unknown; b: unknown };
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
const rowsOf = (): Row[] => ['1', '2', '3'].map((id) => ({ id, a: `a${id}`, b: `b${id}` }));

describe('2.1〜2.7 の総点検の回帰', () => {
  it('C1-01: 直した行を消し、revertChanges() の後に元に戻しても、直したセルは未保存のまま', () => {
    const { state, run } = mount(rowsOf(), { trackChanges: { rows: true } });
    run((grid) => grid.setCellValues([{ rowKey: '2', columnKey: 'a', value: '直した' }]));
    run((grid) => grid.deleteRows(['2']));
    run((grid) => grid.revertChanges());
    expect(state.rows.map((row) => row.a)).toEqual(['a1', 'a2', 'a3']);
    run((grid) => grid.undo());
    expect(state.rows).toHaveLength(2);
    run((grid) => grid.undo());
    expect(state.rows[1]?.a).toBe('直した');
    const changes = run((grid) => grid.getChanges());
    expect(changes.rows.map((change) => [change.rowKey, change.columnKeys])).toEqual([['2', ['a']]]);
    expect(changes.rows[0]?.original.a).toBe('a2');
    run((grid) => grid.undo());
    expect(state.rows[1]?.a).toBe('a2');
    expect(run((grid) => grid.getChanges()).rows).toHaveLength(0);
  });

  it('R1-01: 親が断った変更は、後の書き込みと一緒に入らない(続けて呼んだ分は今までどおり重なる)', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    const { state, run } = mount(rowsOf());
    state.refuse = true;
    run((grid) => grid.setCellValues([{ rowKey: '1', columnKey: 'a', value: '断る' }]));
    state.refuse = false;
    vi.advanceTimersByTime(1500);
    run((grid) => grid.setCellValues([{ rowKey: '2', columnKey: 'a', value: '入る' }]));
    expect(state.rows.map((row) => row.a)).toEqual(['a1', '入る', 'a3']);
    run((grid) => {
      grid.setCellValues([{ rowKey: '1', columnKey: 'b', value: 'x' }]);
      grid.setCellValues([{ rowKey: '3', columnKey: 'b', value: 'y' }]);
    });
    expect(state.rows.map((row) => row.b)).toEqual(['x', 'b2', 'y']);
  });

  it('R1-01: 断ったメモも後の書き込みと一緒に入らない', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    const ref = createRef<SpreadsheetGridHandle<Row>>();
    const state: { refuse: boolean; notes: GridCellNote[] } = { refuse: true, notes: [] };
    const App = () => {
      const [notes, setNotes] = useState<GridCellNote[]>([]);
      state.notes = notes;
      return (
        <SpreadsheetGrid<Row>
          ref={ref}
          rows={rowsOf()}
          columns={columns}
          rowKeyGetter={(row) => row.id}
          height={500}
          cellNotes={notes}
          onCellNotesChange={(next) => {
            if (!state.refuse) {
              setNotes(next);
            }
          }}
        />
      );
    };
    render(<App />);
    act(() => void ref.current?.setCellNotes([{ rowKey: '1', columnKey: 'a', text: '断る' }]));
    state.refuse = false;
    vi.advanceTimersByTime(1500);
    act(() => void ref.current?.setCellNotes([{ rowKey: '2', columnKey: 'a', text: '入る' }]));
    expect(state.notes.map((note) => note.text)).toEqual(['入る']);
  });

  it("R1-02: rowKeyGetter の無い表で 1 回断っても、deleteRows が 'busy' のままにならない", () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    const { state, run } = mount(rowsOf(), { rowKeyGetter: undefined });
    state.refuse = true;
    run((grid) => grid.deleteRows([0]));
    expect(state.rows).toHaveLength(3);
    state.refuse = false;
    vi.advanceTimersByTime(1500);
    run((grid) => grid.deleteRows([0]));
    expect(state.rows.map((row) => row.id)).toEqual(['2', '3']);
    run((grid) => grid.deleteRows([0]));
    expect(state.rows.map((row) => row.id)).toEqual(['3']);
  });

  it('U1-01 / U1-02: setCellValues は、自分の文字の形を持つ値・空にする書き込み・チェックボックスの真偽を断らない', () => {
    class Decimal {
      text: string;
      constructor(text: string) {
        this.text = text;
      }
      toString() {
        return this.text;
      }
    }
    const make = (): Row[] => [{ id: '1', a: new Decimal('1.5'), b: { id: 9 } }];
    const { state, run } = mount(make(), {
      columns: [
        { key: 'a', title: 'A', width: 100 },
        { key: 'b', title: 'B', width: 100, editor: { type: 'checkbox' } },
      ],
    });
    expect(run((grid) => grid.setCellValues([{ rowKey: '1', columnKey: 'a', value: 3 }])).written).toBe(1);
    expect(state.rows[0]?.a).toBe('3');
    expect(run((grid) => grid.setCellValues([{ rowKey: '1', columnKey: 'b', value: true }])).written).toBe(1);
    expect(state.rows[0]?.b).toBe(true);
  });

  it('U1-02: ふつうの列のオブジェクトは、数で上書きせず、空にはできる', () => {
    const { state, run } = mount([{ id: '1', a: { id: 1, name: '田中' }, b: '' }]);
    expect(run((grid) => grid.setCellValues([{ rowKey: '1', columnKey: 'a', value: 5 }])).written).toBe(0);
    expect(state.rows[0]?.a).toEqual({ id: 1, name: '田中' });
    expect(run((grid) => grid.setCellValues([{ rowKey: '1', columnKey: 'a', value: null }])).written).toBe(1);
  });

  const menu = (cellText: string, item: string, between: () => void) => {
    const cell = Array.from(document.querySelectorAll<HTMLElement>('.ssg-body-cell')).find((el) => el.textContent === cellText);
    fireEvent.contextMenu(cell as HTMLElement, { clientX: 20, clientY: 20 });
    act(between);
    const button = Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]')).find((el) =>
      el.textContent?.includes(item),
    );
    if (button) {
      fireEvent.click(button);
    }
    return button;
  };

  it.each([
    ['行を削除', ['新', 'a1', 'a3']],
    ['内容を消す', ['新', 'a1', '', 'a3']],
    ['上に行を挿入', ['新', 'a1', '足した', 'a2', 'a3']],
  ])('C2-04: 右クリックのメニューを開いている間に行が動いても、「%s」は右クリックした行に効く', async (item, expected) => {
    const { state, set } = mount(rowsOf(), {
      enableContextMenu: 'standard',
      createRow: () => ({ id: 'added', a: '足した', b: '' }),
    });
    expect(menu('a2', item, () => set((rows) => [{ id: '0', a: '新', b: '' }, ...rows]))).toBeDefined();
    expect(state.rows.map((row) => row.a ?? '')).toEqual(expected);
  });

  it('C2-04: 右クリックした行が消えたら、メニューを閉じる', async () => {
    const { state, set } = mount(rowsOf(), { enableContextMenu: 'standard' });
    menu('a2', '無い項目', () => set((rows) => rows.filter((row) => row.id !== '2')));
    await act(async () => {});
    expect(document.querySelector('[role="menuitem"]')).toBeNull();
    expect(state.rows).toHaveLength(2);
  });

  it('C2-02: number のエディタは、ホイールの間だけ readOnly(値が増減しない)', () => {
    vi.useFakeTimers();
    const { run } = mount([{ id: '1', a: 5, b: '' }], {
      columns: [{ key: 'a', title: 'A', width: 100, editor: { type: 'number' } }],
    });
    run((grid) => grid.startEditing(0, 0));
    const input = document.querySelector<HTMLInputElement>('input[type="number"]') as HTMLInputElement;
    fireEvent.wheel(input, { deltaY: 20 });
    expect(input.readOnly).toBe(true);
    act(() => vi.runOnlyPendingTimers());
    expect(input.readOnly).toBe(false);
  });
});