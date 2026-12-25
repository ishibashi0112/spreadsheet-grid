// 追加(非依存化 ③-5): historyController のテストです(React 非依存で update / メソッドを直接呼ぶ)。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHistoryController, type HistoryControllerArgs } from './historyController';
import type { GridUiAction } from '../model/gridActions';
import type { CellCoord, UndoRedoState } from '../model/gridTypes.core';

type Row = { id: number };

const makeArgs = (overrides: Partial<HistoryControllerArgs<Row>> = {}) => {
  const onRowsChange = vi.fn<(rows: Row[]) => void>();
  const dispatch = vi.fn<(action: GridUiAction) => void>();
  const onUndoRedoStateChange = vi.fn<(state: UndoRedoState) => void>();
  const onAfterRestore = vi.fn<(cell: CellCoord | null) => void>();
  const args: HistoryControllerArgs<Row> = {
    rows: [{ id: 1 }],
    selection: null,
    activeCell: { row: 0, col: 0 },
    onRowsChange,
    dispatch,
    enabled: true,
    limit: 10,
    onUndoRedoStateChange,
    onAfterRestore,
    ...overrides,
  };
  return { args, onRowsChange, dispatch, onUndoRedoStateChange, onAfterRestore };
};

describe('historyController', () => {
  it('handleRowsChange で積み、undo / redo で rows と UI を復元、自己発行 rows はリセットしない', () => {
    const c = createHistoryController<Row>();
    const t = makeArgs();
    c.update(t.args);
    expect(c.canUndo()).toBe(false);
    const rows2 = [{ id: 2 }];
    c.handleRowsChange(rows2);
    expect(t.onRowsChange).toHaveBeenLastCalledWith(rows2);
    expect(t.onUndoRedoStateChange).toHaveBeenLastCalledWith({ canUndo: true, canRedo: false });
    c.update({ ...t.args, rows: rows2, activeCell: { row: 1, col: 1 } });
    expect(c.canUndo()).toBe(true);

    c.undo();
    expect(t.onRowsChange).toHaveBeenLastCalledWith(t.args.rows);
    expect(t.dispatch.mock.calls.map(([a]) => a.type)).toEqual([
      'selection/clear',
      'cell/activate',
    ]);
    expect(t.onAfterRestore).toHaveBeenLastCalledWith({ row: 0, col: 0 });
    c.update({ ...t.args, rows: t.args.rows });
    expect(c.canUndo()).toBe(false);
    expect(c.canRedo()).toBe(true);
    c.redo();
    expect(t.onRowsChange).toHaveBeenLastCalledWith(rows2);
  });

  it('1.19.0: 足した範囲も履歴に持ち、元に戻すとすべての範囲を selection/setRanges で戻す', () => {
    const c = createHistoryController<Row>();
    const extra = { type: 'cell' as const, range: { start: { row: 0, col: 0 }, end: { row: 0, col: 0 } } };
    const last = { type: 'cell' as const, range: { start: { row: 0, col: 1 }, end: { row: 0, col: 1 } } };
    const t = makeArgs({ selection: last, activeCell: { row: 0, col: 1 }, extraSelections: [extra] });
    c.update(t.args);
    const rows2 = [{ id: 2 }];
    c.handleRowsChange(rows2);
    c.update({ ...t.args, rows: rows2, selection: null, extraSelections: undefined });
    c.undo();
    const setRanges = t.dispatch.mock.calls.map(([a]) => a).find((a) => a.type === 'selection/setRanges');
    expect(setRanges).toEqual({ type: 'selection/setRanges', ranges: [extra, last], active: { row: 0, col: 1 } });
  });

  it('1.20.0: beforeRestore が false なら元に戻す / やり直すをしない(行の編集の取り消しだけ)', () => {
    const c = createHistoryController<Row>();
    let abort = true;
    const beforeRestore = vi.fn(() => (abort ? false : undefined));
    const t = makeArgs({ beforeRestore });
    c.update(t.args);
    const rows2 = [{ id: 2 }];
    c.handleRowsChange(rows2);
    c.update({ ...t.args, rows: rows2 });
    t.onRowsChange.mockClear();
    c.undo();
    expect(beforeRestore).toHaveBeenCalledTimes(1);
    expect(t.onRowsChange).not.toHaveBeenCalled();
    expect(c.canUndo()).toBe(true);
    abort = false;
    c.undo();
    expect(t.onRowsChange).toHaveBeenLastCalledWith(t.args.rows);
  });

  it('amendRowsChange は直前の変更を差し替え、履歴を積まない(元に戻す 1 回で変更前へ)', () => {
    const c = createHistoryController<Row>();
    const t = makeArgs();
    c.update(t.args);
    const filled = [{ id: 2 }];
    c.handleRowsChange(filled);
    c.update({ ...t.args, rows: filled });
    const amended = [{ id: 3 }];
    c.amendRowsChange(amended);
    expect(t.onRowsChange).toHaveBeenLastCalledWith(amended);
    // 自己発行の rows が戻ってきても履歴はリセットしない。
    c.update({ ...t.args, rows: amended });
    expect(c.canUndo()).toBe(true);
    c.undo();
    expect(t.onRowsChange).toHaveBeenLastCalledWith(t.args.rows);
    c.update({ ...t.args, rows: t.args.rows });
    expect(c.canUndo()).toBe(false);
    c.redo();
    expect(t.onRowsChange).toHaveBeenLastCalledWith(amended);
  });

  it('amendRowsChange は親がまだ rows を戻していなくても差し替える', () => {
    const c = createHistoryController<Row>();
    const t = makeArgs();
    c.update(t.args);
    c.handleRowsChange([{ id: 2 }]);
    const amended = [{ id: 3 }];
    c.amendRowsChange(amended);
    c.update({ ...t.args, rows: amended });
    expect(c.canUndo()).toBe(true);
    // 履歴無効でも onRowsChange へは渡す。
    const d = createHistoryController<Row>();
    const u = makeArgs({ enabled: false });
    d.update(u.args);
    d.amendRowsChange(amended);
    expect(u.onRowsChange).toHaveBeenLastCalledWith(amended);
    expect(d.canUndo()).toBe(false);
  });

  it('外部からの rows 差し替えで履歴をリセットし、状態が変わったときだけ通知する', () => {
    const c = createHistoryController<Row>();
    const t = makeArgs();
    c.update(t.args);
    expect(t.onUndoRedoStateChange).not.toHaveBeenCalled();
    c.handleRowsChange([{ id: 2 }]);
    expect(t.onUndoRedoStateChange).toHaveBeenCalledTimes(1);
    const external = [{ id: 3 }];
    c.update({ ...t.args, rows: external });
    expect(t.onUndoRedoStateChange).toHaveBeenCalledTimes(2);
    expect(t.onUndoRedoStateChange).toHaveBeenLastCalledWith({ canUndo: false, canRedo: false });
    // 同じ rows 参照での update / 状態不変の再差し替えは通知しない。
    c.update({ ...t.args, rows: external });
    c.update({ ...t.args, rows: [{ id: 4 }] });
    expect(t.onUndoRedoStateChange).toHaveBeenCalledTimes(2);
  });

  // 追加(後から読む入口 段 9 / D4-01): 読み込み中(paused)は元に戻す / やり直すを止めるが、その間の変更は積み、履歴を消さない。
  it('paused の間は元に戻せないが、グリッドの変更は積み、終わったらその変更から元に戻せる', () => {
    const c = createHistoryController<Row>();
    const t = makeArgs();
    c.update(t.args);
    const rows2 = [{ id: 2 }];
    c.handleRowsChange(rows2);
    c.update({ ...t.args, rows: rows2 });
    expect(c.canUndo()).toBe(true);
    c.update({ ...t.args, rows: rows2, paused: true });
    expect(c.canUndo()).toBe(false);
    expect(t.onUndoRedoStateChange).toHaveBeenLastCalledWith({ canUndo: false, canRedo: false });
    // 読み込みの間に開いていたエディタを確定した(親がその行を描く)。
    const rows3 = [{ id: 3 }];
    c.handleRowsChange(rows3);
    c.update({ ...t.args, rows: rows3, paused: true });
    c.undo();
    expect(t.onRowsChange).toHaveBeenLastCalledWith(rows3);
    c.update({ ...t.args, rows: rows3 });
    expect(c.canUndo()).toBe(true);
    c.undo();
    expect(t.onRowsChange).toHaveBeenLastCalledWith(rows2);
    c.update({ ...t.args, rows: rows2 });
    c.undo();
    expect(t.onRowsChange).toHaveBeenLastCalledWith(t.args.rows);
  });

  it('無効 / onRowsChange なし / update 前は no-op、clearHistory で消える', () => {
    const c = createHistoryController<Row>();
    c.handleRowsChange([{ id: 2 }]);
    c.undo();
    expect(c.canUndo()).toBe(false);

    const disabled = makeArgs({ enabled: false });
    c.update(disabled.args);
    c.handleRowsChange([{ id: 2 }]);
    expect(disabled.onRowsChange).toHaveBeenCalledTimes(1);
    expect(c.canUndo()).toBe(false);

    const noHandler = makeArgs({ onRowsChange: undefined });
    c.update(noHandler.args);
    c.handleRowsChange([{ id: 2 }]);
    expect(c.canUndo()).toBe(false);

    const active = makeArgs();
    c.update(active.args);
    c.handleRowsChange([{ id: 5 }]);
    expect(c.canUndo()).toBe(true);
    c.clearHistory();
    expect(c.canUndo()).toBe(false);
    expect(active.onUndoRedoStateChange).toHaveBeenLastCalledWith({ canUndo: false, canRedo: false });
  });

  // 追加(1.1.0 / AP-14): applyRows の関数の形と undoable: false。
  describe('applyRows', () => {
    type Live = { id: number; price: number; memo: string };
    const makeLive = () => {
      const onRowsChange = vi.fn<(rows: Live[]) => void>();
      const base: HistoryControllerArgs<Live> = {
        rows: [
          { id: 1, price: 10, memo: '' },
          { id: 2, price: 20, memo: '' },
        ],
        selection: null,
        activeCell: null,
        onRowsChange,
        dispatch: vi.fn(),
        enabled: true,
        limit: 10,
        rowKeyGetter: (row) => row.id,
      };
      const c = createHistoryController<Live>();
      c.update(base);
      // 親が受け取った rows をそのまま返す(描き直し = update)。
      const render = () => {
        const last = onRowsChange.mock.calls[onRowsChange.mock.calls.length - 1]?.[0];
        if (last) {
          base.rows = last;
          c.update({ ...base });
        }
        return base.rows;
      };
      return { c, onRowsChange, render, base };
    };
    const tick = (rows: Live[], delta: number) => rows.map((row) => ({ ...row, price: row.price + delta }));

    it('既定は履歴に積む(1.0 と同じ)。関数の形は最後に渡した rows を受け取る', () => {
      const { c, onRowsChange, render, base } = makeLive();
      const first = base.rows;
      c.applyRows((prev) => tick(prev, 1));
      // 描き直す前に続けて呼んでも、前の結果に重ねる。
      c.applyRows((prev) => tick(prev, 1));
      expect(onRowsChange.mock.calls[1]?.[0].map((row) => row.price)).toEqual([12, 22]);
      render();
      expect(c.canUndo()).toBe(true);
      c.undo();
      render();
      c.undo();
      expect(render()).toBe(first);
    });

    // 追加(1.14.0): 関数の形で同じ配列を返したら何もしない(空の元に戻すを積まない)。配列の形は今までどおり。
    it('関数の形で同じ配列を返したら履歴に積まず onRowsChange も呼ばない', () => {
      const { c, onRowsChange, base } = makeLive();
      c.applyRows((prev) => prev);
      expect(onRowsChange).not.toHaveBeenCalled();
      expect(c.canUndo()).toBe(false);
      c.applyRows(base.rows);
      expect(onRowsChange).toHaveBeenCalledTimes(1);
      expect(c.canUndo()).toBe(true);
    });

    it('undoable: false は履歴を消さず積みもせず、元に戻すは編集だけを取り消す(外の更新は残る)', () => {
      const { c, render } = makeLive();
      // グリッドでの編集(memo)。
      const current = render();
      c.handleRowsChange(current.map((row) => (row.id === 1 ? { ...row, memo: 'A' } : row)));
      render();
      // 外からの更新を 3 回。
      for (let index = 0; index < 3; index += 1) {
        c.applyRows((prev) => tick(prev, 1), { undoable: false });
        render();
      }
      expect(c.canUndo()).toBe(true);
      expect(c.canRedo()).toBe(false);
      c.undo();
      expect(render()).toEqual([
        { id: 1, price: 13, memo: '' },
        { id: 2, price: 23, memo: '' },
      ]);
      expect(c.canUndo()).toBe(false);
      // やり直しも、その後の外の更新を残したまま。
      c.applyRows((prev) => tick(prev, 1), { undoable: false });
      render();
      expect(c.canRedo()).toBe(true);
      c.redo();
      expect(render()).toEqual([
        { id: 1, price: 14, memo: 'A' },
        { id: 2, price: 24, memo: '' },
      ]);
    });

    it('undoable: false の後でも、rows を外から差し替えれば履歴は消える(これまでどおり)', () => {
      const { c, render, base } = makeLive();
      c.handleRowsChange(render().map((row) => ({ ...row, memo: 'x' })));
      render();
      c.applyRows((prev) => tick(prev, 1), { undoable: false });
      render();
      c.update({ ...base, rows: tick(base.rows, 5) });
      expect(c.canUndo()).toBe(false);
    });

    // 追加(2.8.1 / 総点検 V3-05)
    it('readOnly の間(enabled が false)に入れた更新でも、履歴は残り、元に戻してもその更新は残る', () => {
      const { c, onRowsChange, render, base } = makeLive();
      c.handleRowsChange(render().map((row) => (row.id === 1 ? { ...row, memo: 'A' } : row)));
      const rows = render();
      c.update({ ...base, rows, enabled: false });
      c.applyRows((prev) => tick(prev, 1), { undoable: false });
      const ticked = onRowsChange.mock.lastCall?.[0] as typeof rows;
      c.update({ ...base, rows: ticked, enabled: false });
      c.update({ ...base, rows: ticked });
      expect(c.canUndo()).toBe(true);
      c.undo();
      expect(onRowsChange.mock.lastCall?.[0]).toEqual(ticked.map((row) => (row.id === 1 ? { ...row, memo: '' } : row)));
    });

    // 追加(1.1.0 / AP-14 の見直し)
    it('外からの更新の直後(親が描き直す前)に元に戻しても、その更新は残る', () => {
      const { c, render } = makeLive();
      c.handleRowsChange(render().map((row) => (row.id === 1 ? { ...row, memo: 'A' } : row)));
      render();
      c.applyRows((prev) => tick(prev, 1), { undoable: false });
      c.undo();
      expect(render()).toEqual([
        { id: 1, price: 11, memo: '' },
        { id: 2, price: 21, memo: '' },
      ]);
      c.redo();
      expect(render()).toEqual([
        { id: 1, price: 11, memo: 'A' },
        { id: 2, price: 21, memo: '' },
      ]);
    });

    it('rows の変わらない描き直し(グリッドだけが先に描かれる)でも、関数の形の prev は最後に渡した rows', () => {
      const { c, onRowsChange, base } = makeLive();
      c.applyRows((prev) => tick(prev, 1), { undoable: false });
      c.update({ ...base });
      c.applyRows((prev) => tick(prev, 1), { undoable: false });
      expect(onRowsChange.mock.calls[1]?.[0].map((row) => row.price)).toEqual([12, 22]);
    });

    it('行キーが無い表で行の数が変わる編集は、取り直さずに編集の前の rows を戻す(値が別の行へずれない)', () => {
      const { c, render, base } = makeLive();
      base.rowKeyGetter = undefined;
      c.update({ ...base });
      const before = base.rows;
      c.handleRowsChange(before.filter((row) => row.id !== 1));
      render();
      c.applyRows((prev) => tick(prev, 1), { undoable: false });
      render();
      c.undo();
      expect(render()).toBe(before);
    });

    it('履歴が無効なら onRowsChange へ渡すだけ', () => {
      const { c, onRowsChange, base } = makeLive();
      c.update({ ...base, enabled: false });
      c.applyRows((prev) => tick(prev, 1));
      c.applyRows([], { undoable: false });
      expect(onRowsChange).toHaveBeenCalledTimes(2);
      expect(c.canUndo()).toBe(false);
    });
  });
});

// 追加(大量行の速さ / P3-03): 履歴は前の rows を差分で持ちます(logic/historyRows)。前の配列がもう使われていない(GC で消えた)
//   ときも、元に戻す / やり直す / 外からの更新を挟んだ元に戻すが同じ中身になることを確かめます。
describe('historyController(差分で持つ履歴)', () => {
  class GoneRef {
    deref() {
      return undefined;
    }
  }
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  type Item = { id: number; value: number; memo: string };
  const setup = () => {
    vi.stubGlobal('WeakRef', GoneRef);
    const onRowsChange = vi.fn<(rows: Item[]) => void>();
    const base: HistoryControllerArgs<Item> = {
      rows: Array.from({ length: 500 }, (_, id) => ({ id, value: id, memo: '' })),
      selection: null,
      activeCell: null,
      onRowsChange,
      dispatch: vi.fn(),
      enabled: true,
      limit: 100,
      rowKeyGetter: (row) => row.id,
    };
    const c = createHistoryController<Item>();
    c.update(base);
    const render = () => {
      const last = onRowsChange.mock.calls[onRowsChange.mock.calls.length - 1]?.[0];
      if (last && last !== base.rows) {
        base.rows = last;
        c.update({ ...base });
      }
      return base.rows;
    };
    const editCell = (index: number, patch: Partial<Item>) => {
      const next = render().slice();
      next[index] = { ...next[index], ...patch };
      c.handleRowsChange(next);
      return render();
    };
    return { c, render, editCell };
  };
  const snapshot = (rows: readonly Item[]) => rows.map((row) => ({ ...row }));

  it('編集を重ねてから元に戻す / やり直すと、どの段も同じ中身', () => {
    const { c, render, editCell } = setup();
    const states = [snapshot(render())];
    for (let step = 0; step < 12; step += 1) {
      editCell((step * 37) % 500, { value: -step });
      states.push(snapshot(render()));
    }
    for (let step = 11; step >= 0; step -= 1) {
      c.undo();
      expect(render()).toEqual(states[step]);
    }
    expect(c.canUndo()).toBe(false);
    for (let step = 1; step <= 12; step += 1) {
      c.redo();
      expect(render()).toEqual(states[step]);
    }
  });

  it('外からの更新を挟んでも、編集だけを取り消す', () => {
    const { c, render, editCell } = setup();
    editCell(3, { memo: 'A' });
    editCell(7, { memo: 'B' });
    for (let tick = 0; tick < 3; tick += 1) {
      c.applyRows((prev) => prev.map((row, index) => (index % 50 === 0 ? { ...row, value: row.value + 1 } : row)), {
        undoable: false,
      });
      render();
    }
    c.undo();
    expect(render()[7].memo).toBe('');
    expect(render()[3].memo).toBe('A');
    expect(render()[0].value).toBe(3);
    c.undo();
    expect(render()[3].memo).toBe('');
    expect(render()[50].value).toBe(53);
    c.redo();
    c.redo();
    expect(render()[3].memo).toBe('A');
    expect(render()[7].memo).toBe('B');
    expect(render()[100].value).toBe(103);
  });
});