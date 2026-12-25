// @vitest-environment jsdom
// 追加(2.8.1): 2.8.0 の総点検(docs/audits/2026-12-25-sweep/)で見つけた不具合の回帰テストです(所見の ID をテストの名前に書く)。
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { createRef, useState } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GridCellNote, GridColumn, SpreadsheetGridHandle, SpreadsheetGridProps } from './index';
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

describe('2.8.0 の総点検の回帰', () => {
  const grouped: GridColumn<Row>[] = [{ key: 'g', title: 'G', width: 100, rowGroup: true }, ...columns];
  it.each<[string, Partial<SpreadsheetGridProps<Row>>]>([
    ['ふつうの表', {}],
    ['行グループ', { columns: grouped }],
    ['ラベル行', { labelRow: { isLabelRow: (row) => row.id === '1', getLabel: () => '見出し' } }],
    ['差分の表示', { trackChanges: { baseline: rowsOf(), showRemoved: false } }],
    ['ページ送り', { pagination: { pageSize: 20 } }],
  ])('V1-05: 標準の右クリックのメニューを開いている間に行が減っても落ちず、メニューを閉じる(%s)', async (_, props) => {
    const { state, set } = mount(rowsOf(), { enableContextMenu: 'standard', ...props });
    fireEvent.contextMenu(cellOf('a9'), { clientX: 20, clientY: 20 });
    expect(document.querySelector('[role="menuitem"]')).not.toBeNull();
    act(() => set((rows) => rows.slice(0, 2)));
    await act(async () => {});
    expect(document.querySelector('[role="menuitem"]')).toBeNull();
    expect(document.querySelector('.ssg-root')).not.toBeNull();
    expect(state.rows).toHaveLength(2);
  });

  it('V1-05: 複数の行を選んで開いたメニューも、空になった表で落ちない', async () => {
    const { run, set } = mount(rowsOf(), { enableContextMenu: 'standard' });
    run((grid) => grid.selectRange({ start: { row: 6, col: 0 }, end: { row: 8, col: 1 } }));
    fireEvent.contextMenu(cellOf('a8'), { clientX: 20, clientY: 20 });
    act(() => set(() => []));
    await act(async () => {});
    expect(document.querySelector('[role="menuitem"]')).toBeNull();
    expect(document.querySelector('.ssg-root')).not.toBeNull();
  });

  it('V3-02: メモを書いている間に行が減っても落ちず、書いたメモを保存して閉じる', async () => {
    const onCellNotesChange = vi.fn<(notes: GridCellNote[]) => void>();
    const { run, set } = mount(rowsOf(), { cellNotes: [], onCellNotesChange });
    run((grid) => grid.openCellNote(8, 0));
    await vi.waitFor(() => expect(document.querySelector('.ssg-note-editor-input')).not.toBeNull());
    fireEvent.input(document.querySelector('.ssg-note-editor-input') as HTMLTextAreaElement, { target: { value: '大事' } });
    await act(async () => set((rows) => rows.slice(0, 2)));
    expect(document.querySelector('.ssg-note-editor-input')).toBeNull();
    expect(onCellNotesChange.mock.calls.map(([notes]) => notes.map(({ rowKey, text }) => [rowKey, text]))).toEqual([
      [['9', '大事']],
    ]);
  });

  it('V1-08: ホイールの直後に届いたキーは、readOnly を戻してから通す', () => {
    vi.useFakeTimers();
    const { run } = mount([{ id: '1', g: '', a: 5, b: '' }], {
      columns: [{ key: 'a', title: 'A', width: 100, editor: { type: 'number' } }],
    });
    run((grid) => grid.startEditing(0, 0));
    const input = document.querySelector<HTMLInputElement>('input[type="number"]') as HTMLInputElement;
    fireEvent.wheel(input, { deltaY: 20 });
    expect(input.readOnly).toBe(true);
    fireEvent.keyDown(input, { key: '1' });
    expect(input.readOnly).toBe(false);
    // 次のホイールでもまた止まり、キーが無ければ次のタスクで戻る。
    fireEvent.wheel(input, { deltaY: 20 });
    expect(input.readOnly).toBe(true);
    act(() => vi.runOnlyPendingTimers());
    expect(input.readOnly).toBe(false);
  });

  it('V1-03: 書き込み 2 回の間に 1 秒を超える同期の処理があっても、1 回目が消えない', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    const { state, run } = mount(rowsOf(3));
    run((grid) => {
      grid.setCellValues([{ rowKey: '1', columnKey: 'a', value: 'x' }]);
      vi.setSystemTime(Date.now() + 1500);
      grid.setCellValues([{ rowKey: '2', columnKey: 'a', value: 'y' }]);
    });
    expect(state.rows.map((row) => row.a)).toEqual(['x', 'y', 'a3']);
  });

  it('V3-03: 編集中の行が消えたら、続きの文字を別の行へ書かず、案内を出す(手が止まれば選び直して打てる)', async () => {
    const { state, run, set } = mount(rowsOf(4));
    const root = document.querySelector<HTMLElement>('.ssg-shell') as HTMLElement;
    run((grid) => {
      grid.setActiveCell({ row: 1, col: 0 });
      grid.focus();
    });
    fireEvent.keyDown(root, { key: 'x' });
    expect(document.querySelector('.ssg-cell-editor-input')).not.toBeNull();
    await act(async () => set((rows) => rows.filter((row) => row.id !== '2')));
    expect(document.querySelector('.ssg-cell-editor-input')).toBeNull();
    for (const key of ['y', 'z', 'Enter', 'Delete']) {
      fireEvent.keyDown(root, { key });
    }
    await act(async () => {});
    expect(document.querySelector('.ssg-cell-editor-input')).toBeNull();
    expect(state.rows.map((row) => row.a)).toEqual(['a1', 'a3', 'a4']);
    await vi.waitFor(() =>
      expect(document.querySelector('.ssg-grid-notice')?.textContent).toContain('続きの入力を止めました'),
    );
    run((grid) => grid.setActiveCell({ row: 2, col: 0 }));
    fireEvent.keyDown(root, { key: 'y' });
    expect(document.querySelector('.ssg-cell-editor-input')).not.toBeNull();
  });

  const late = (props: Partial<SpreadsheetGridProps<Row>> = {}) => {
    const queue: Row[][] = [];
    const handle = mount(rowsOf(4), { onRowsChange: (next) => queue.push(next), ...props });
    return { ...handle, queue, settle: () => act(async () => handle.set(() => queue.shift() as Row[])) };
  };

  const wait = (ms: number) => act(async () => new Promise((resolve) => setTimeout(resolve, ms)));
  const edit = async (run: ReturnType<typeof mount>['run'], row: number, value: string) => {
    run((grid) => {
      grid.setActiveCell({ row, col: 0 });
      grid.focus();
    });
    fireEvent.keyDown(document.querySelector('.ssg-shell') as HTMLElement, { key: 'F2' });
    const input = document.querySelector('.ssg-cell-editor-input') as HTMLInputElement;
    fireEvent.change(input, { target: { value } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await wait(20);
  };
  const valuesOf = (rows: Row[], count = 2) => rows.slice(0, count).map((row) => row.a);

  it('V4-03: 親が rows を遅れて入れる間に続けて編集しても、前の編集が消えず、1 つずつ元に戻せる', async () => {
    const { state, run, queue, settle } = late({ trackChanges: true });
    await edit(run, 0, 'x');
    await edit(run, 1, 'y');
    await edit(run, 0, 'z');
    // 初めは断る親かもしれないので重ねない。1 つ目が遅れて入ったら、抜けた編集を足して 1 回だけ渡し直す。
    expect(queue.map((rows) => valuesOf(rows))).toEqual([['x', 'a2'], ['a1', 'y'], ['z', 'a2']]);
    await settle();
    expect(queue.map((rows) => valuesOf(rows))).toEqual([['a1', 'y'], ['z', 'a2'], ['z', 'y']]);
    await settle();
    await settle();
    await settle();
    expect(queue).toEqual([]);
    expect(state.rows.map((row) => row.a)).toEqual(['z', 'y', 'a3', 'a4']);
    expect(run((grid) => grid.getChanges().rows.map(({ rowKey }) => rowKey))).toEqual(['1', '2']);
    for (const expected of [['x', 'y'], ['x', 'a2'], ['a1', 'a2']]) {
      run((grid) => grid.undo());
      await settle();
      expect(valuesOf(state.rows)).toEqual(expected);
    }
    expect(run((grid) => grid.getChanges().rows)).toEqual([]);
    // 遅れて入れる親と分かった後は、初めから重ねて渡す。
    await edit(run, 0, 'p');
    await edit(run, 1, 'q');
    expect(queue.map((rows) => valuesOf(rows))).toEqual([['p', 'a2'], ['p', 'q']]);
  });

  it('V4-03: 途中の rows を飛ばして最後だけ描く親(startTransition)でも、前の編集が消えない', async () => {
    const { state, run, queue, set } = late({ trackChanges: true });
    await edit(run, 0, 'x');
    await edit(run, 1, 'y');
    await act(async () => set(() => queue[1] as Row[]));
    expect(queue.map((rows) => valuesOf(rows))).toEqual([['x', 'a2'], ['a1', 'y'], ['x', 'y']]);
    await act(async () => set(() => queue[2] as Row[]));
    expect(queue).toHaveLength(3);
    expect(valuesOf(state.rows)).toEqual(['x', 'y']);
    expect(run((grid) => grid.getChanges().rows.map(({ rowKey }) => rowKey))).toEqual(['1', '2']);
  });

  it('V4-03: 1 秒より長くかかる親が、間を空けた 2 つの編集を順に入れても、1 つ目が消えない', async () => {
    const { state, run, queue, settle } = late({ trackChanges: true });
    await edit(run, 0, 'x');
    await wait(1050);
    await edit(run, 1, 'y');
    await settle();
    await settle();
    await settle();
    expect(queue).toEqual([]);
    expect(valuesOf(state.rows)).toEqual(['x', 'y']);
    expect(run((grid) => grid.getChanges().rows.map(({ rowKey }) => rowKey))).toEqual(['1', '2']);
  });

  it.each<[string, boolean, boolean]>([
    ['その場で入れる親', false, false],
    ['すべての行を写して入れる親', true, false],
    ['タイマーの中の applyRows の後', false, true],
  ])('V4-03 の見直し: 親が断った編集は、すぐ次の編集に混ざらない(%s)', async (_name, copies, afterTimer) => {
    const asked: unknown[][] = [];
    const { state, run, set } = mount(rowsOf(4), {
      trackChanges: true,
      onRowsChange: (next) => {
        asked.push(valuesOf(next));
        if (!next.some((row) => row.a === 'bad')) {
          set(() => (copies ? next.map((row) => ({ ...row })) : next));
        }
      },
    });
    if (afterTimer) {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
        run((grid) => grid.applyRows((prev) => prev.map((row) => ({ ...row, b: 'live' })), { undoable: false }));
      });
    }
    await edit(run, 0, 'bad');
    await edit(run, 1, 'good');
    expect(asked.at(-1)).toEqual(['a1', 'good']);
    expect(valuesOf(state.rows)).toEqual(['a1', 'good']);
    await edit(run, 0, 'bad');
    await edit(run, 2, 'ok');
    expect(valuesOf(state.rows, 3)).toEqual(['a1', 'good', 'ok']);
  });

  it('A3-03 の見直し: 断った編集のすぐ後に保存の応答を取り込むと、サーバーの値が入る', async () => {
    const { state, run, set } = mount(rowsOf(4), {
      trackChanges: true,
      onRowsChange: (next) => {
        if (!next.some((row) => row.a === 'bad')) {
          set(() => next);
        }
      },
    });
    await edit(run, 1, 'ok');
    await edit(run, 0, 'bad');
    run((grid) => grid.applyRows((prev) => prev.map((row) => ({ ...row, a: `s${row.id}`, b: 'saved' })), { asSaved: true }));
    await wait(0);
    expect(state.rows[0]).toMatchObject({ a: 's1', b: 'saved' });
    expect(state.rows[2]).toMatchObject({ a: 's3', b: 'saved' });
  });

  it('A3-01: 行を写して入れる親(structuralSharing)でも、未保存に数え、元に戻せる', async () => {
    const { state, run, set } = mount(rowsOf(3), {
      trackChanges: true,
      onRowsChange: (next) => set((prev) => next.map((row, index) => (row === prev[index] ? row : { ...row }))),
    });
    run((grid) => grid.setCellValues([{ rowKey: '2', columnKey: 'a', value: 'x' }]));
    expect(state.rows[1]?.a).toBe('x');
    expect(run((grid) => grid.getChanges().rows.map(({ rowKey }) => rowKey))).toEqual(['2']);
    run((grid) => grid.undo());
    expect(state.rows[1]?.a).toBe('a2');
    expect(run((grid) => grid.getChanges().rows)).toEqual([]);
  });

  it('A3-03: 編集が描かれる前に保存の応答を取り込んでも、編集の値と未保存の印が残る', async () => {
    const { state, run, settle } = late({ trackChanges: true });
    run((grid) => grid.setCellValues([{ rowKey: '2', columnKey: 'a', value: 'x' }]));
    await act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
    run((grid) => grid.applyRows((prev) => prev.map((row) => ({ ...row, a: `a${row.id}`, b: 'saved' })), { asSaved: true }));
    await settle();
    await settle();
    expect(state.rows.map((row) => [row.a, row.b])).toEqual([['a1', 'saved'], ['x', 'saved'], ['a3', 'saved'], ['a4', 'saved']]);
    expect(run((grid) => grid.getChanges().rows.map(({ rowKey }) => rowKey))).toEqual(['2']);
  });

  it.each([['初めの編集', false], ['遅れて入れる親と分かった後', true]])(
    '点検アプリの確かめ直し: 親が入れる前に 2 回編集してすぐ元に戻しても、履歴と未保存の印が残る(%s)',
    async (_name, learned) => {
      const { state, run, queue, settle } = late({ trackChanges: true });
      if (learned) {
        await edit(run, 3, 'w');
        await settle();
      }
      const others = learned ? ['4'] : [];
      const keys = () => run((grid) => grid.getChanges().rows.map(({ rowKey }) => rowKey));
      await edit(run, 0, 'x');
      await edit(run, 1, 'y');
      run((grid) => grid.undo());
      await wait(0);
      for (let count = 0; count < 6 && queue.length > 0; count += 1) {
        await settle();
      }
      expect(queue).toEqual([]);
      expect(valuesOf(state.rows)).toEqual(['x', 'a2']);
      expect(run((grid) => [grid.canUndo(), grid.canRedo()])).toEqual([true, true]);
      expect(keys()).toEqual(['1', ...others]);
      run((grid) => grid.redo());
      await settle();
      expect(valuesOf(state.rows)).toEqual(['x', 'y']);
      expect(keys()).toEqual(['1', '2', ...others]);
    },
  );

  it.each([
    ['まだ遅い親と分からないとき', false],
    ['遅い親と分かっているとき', true],
  ])('点検アプリの確かめ直し: 親が入れる前に 2 回編集して 2 回とも元に戻すと、どちらも残らない(%s)', async (_name, learned) => {
    const { state, run, queue, settle } = late({ trackChanges: true });
    if (learned) {
      await edit(run, 3, 'w');
      await settle();
    }
    const others = learned ? ['4'] : [];
    const keys = () => run((grid) => grid.getChanges().rows.map(({ rowKey }) => rowKey));
    await edit(run, 0, 'x');
    await edit(run, 1, 'y');
    run((grid) => grid.undo());
    run((grid) => grid.undo());
    await wait(0);
    for (let count = 0; count < 8 && queue.length > 0; count += 1) {
      await settle();
    }
    expect(queue).toEqual([]);
    expect(valuesOf(state.rows)).toEqual(['a1', 'a2']);
    expect(run((grid) => [grid.canUndo(), grid.canRedo()])).toEqual([learned, true]);
    expect(keys()).toEqual(others);
    run((grid) => grid.redo());
    await settle();
    expect(valuesOf(state.rows)).toEqual(['x', 'a2']);
    run((grid) => grid.redo());
    await settle();
    expect(valuesOf(state.rows)).toEqual(['x', 'y']);
    expect(keys()).toEqual(['1', '2', ...others]);
  });

  it.each([['asSaved', { asSaved: true }], ['undoable: false', { undoable: false }]])(
    '点検アプリの確かめ直し: 外からの更新(%s)が入る前に編集しても、未保存の印が残る',
    async (_name, options) => {
      const { state, run, queue, settle } = late({ trackChanges: { rows: true } });
      run((grid) => grid.applyRows((prev) => prev.map((row) => ({ ...row, b: 'live' })), options));
      await wait(0);
      await edit(run, 1, 'y');
      run((grid) => grid.deleteRows(['4']));
      await wait(0);
      for (let count = 0; count < 6 && queue.length > 0; count += 1) {
        await settle();
      }
      expect(queue).toEqual([]);
      expect(state.rows.map((row) => [row.a, row.b])).toEqual([['a1', 'live'], ['y', 'live'], ['a3', 'live']]);
      const changes = run((grid) => grid.getChanges());
      expect(changes.rows.map(({ rowKey }) => rowKey)).toEqual(['2']);
      expect(changes.removed?.map(({ rowKey }) => rowKey)).toEqual(['4']);
      expect(run((grid) => grid.canUndo())).toBe(true);
    },
  );

  it.each<[string, () => void]>([
    ['Ctrl+A', () => void fireEvent.keyDown(document.querySelector('.ssg-shell') as HTMLElement, { key: 'a', ctrlKey: true })],
    ['Shift+↓', () => void fireEvent.keyDown(document.querySelector('.ssg-shell') as HTMLElement, { key: 'ArrowDown', shiftKey: true })],
  ])('A2-1: enableRangeSelection={false} の表は、%s の後に押したセルだけが Delete の対象', (_name, select) => {
    const { state, view, ref } = mount(rowsOf(4), { enableRangeSelection: false });
    const press = (text: string, init = {}) => {
      fireEvent.pointerDown(cellOf(text), { button: 0, pointerId: 1, pointerType: 'mouse', ...init });
      fireEvent.pointerUp(window, { button: 0, pointerId: 1, pointerType: 'mouse' });
    };
    press('a1');
    select();
    press('b4');
    expect(ref.current?.getSelection()).toBeNull();
    fireEvent.keyDown(view.container.querySelector('.ssg-shell') as HTMLElement, { key: 'Delete' });
    expect(state.rows.map((row) => [row.a, row.b || ''])).toEqual([['a1', 'b1'], ['a2', 'b2'], ['a3', 'b3'], ['a4', '']]);
  });

  it('A2-1 の見直し: 範囲の選択の無い表は、Ctrl+A の後に setActiveCell で移っても、そのセルだけが Delete の対象', () => {
    const { state, ref, run } = mount(rowsOf(4), { enableRangeSelection: false });
    run((grid) => {
      grid.setActiveCell({ row: 0, col: 0 });
      grid.focus();
    });
    const shell = document.querySelector('.ssg-shell') as HTMLElement;
    fireEvent.keyDown(shell, { key: 'a', ctrlKey: true });
    expect(ref.current?.getSelection()).not.toBeNull();
    run((grid) => grid.setActiveCell({ row: 3, col: 1 }));
    expect(ref.current?.getSelection()).toBeNull();
    fireEvent.keyDown(shell, { key: 'Delete' });
    expect(state.rows.map((row) => [row.a, row.b || ''])).toEqual([['a1', 'b1'], ['a2', 'b2'], ['a3', 'b3'], ['a4', '']]);
  });

  it('A2-1: 右クリックで移したときも、範囲の選択の無い表に前の範囲を残さない', () => {
    const { ref, view } = mount(rowsOf(4), { enableRangeSelection: false, enableContextMenu: 'standard' });
    act(() => ref.current?.setActiveCell({ row: 0, col: 0 }));
    fireEvent.keyDown(view.container.querySelector('.ssg-shell') as HTMLElement, { key: 'ArrowDown', shiftKey: true });
    expect(ref.current?.getSelection()).not.toBeNull();
    fireEvent.contextMenu(cellOf('b4'), { button: 2 });
    expect(ref.current?.getSelection()).toBeNull();
  });

  it('V1-07: 範囲の外を右クリックして開いたメニューの「変更を取り消す」は、前の範囲に効かない', () => {
    const { ref, run, state } = mount(rowsOf(8), { trackChanges: true, enableContextMenu: 'standard' });
    run((grid) => grid.setCellValues([0, 1, 6].map((rowIndex) => ({ rowKey: String(rowIndex + 1), columnKey: 'a', value: `x${rowIndex + 1}` }))));
    run((grid) => grid.selectRange({ start: { row: 0, col: 0 }, end: { row: 1, col: 0 } }));
    fireEvent.contextMenu(cellOf('x7'), { button: 2 });
    const items = Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]'));
    expect(items.map((item) => item.textContent).filter((text) => text?.includes('変更を取り消す'))).toEqual(['このセルの変更を取り消す']);
    fireEvent.click(items.find((item) => item.textContent === 'このセルの変更を取り消す') as HTMLElement);
    expect(state.rows.map((row) => row.a)).toEqual(['x1', 'x2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8']);
    // 範囲の中の右クリックは、範囲の変更をまとめて取り消せる(今までどおり)。
    run((grid) => grid.selectRange({ start: { row: 0, col: 0 }, end: { row: 1, col: 0 } }));
    fireEvent.contextMenu(cellOf('x2'), { button: 2 });
    fireEvent.click(
      Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]')).find((item) => item.textContent === '選択範囲の変更を取り消す') as HTMLElement,
    );
    expect(state.rows.slice(0, 2).map((row) => row.a)).toEqual(['a1', 'a2']);
    expect(ref.current?.getChanges().rows).toEqual([]);
  });

  it('V2-05: キーが constructor / toString / valueOf / __proto__ の列でも、幅が数で、フィルターが掛かっていない', () => {
    const keys = ['constructor', 'toString', 'valueOf', '__proto__'];
    const { ref, view } = mount(rowsOf(3), {
      columns: [columns[0] as GridColumn<Row>, ...keys.map((key) => ({ key, title: key, width: 90, filterType: 'text' as const, getValue: () => 'v' }))],
    });
    const headers = Array.from(view.container.querySelectorAll<HTMLElement>('[role="columnheader"]')).filter((el) => keys.includes(el.textContent ?? '') || el.textContent?.startsWith('A'));
    expect(headers.length).toBeGreaterThanOrEqual(1);
    expect(view.container.querySelectorAll('.ssg-body-cell').length).toBe(3 * 5);
    expect(ref.current?.getState().columnWidths).toEqual({});
    expect(ref.current?.getRowCounts()).toMatchObject({ shown: 3, total: 3 });
    expect(view.container.innerHTML).not.toMatch(/NaN|\[object|function /);
  });
});