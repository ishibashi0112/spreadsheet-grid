// 追加(非依存化 ④-1): 外部 store(createGridStore)の純粋テストです(React 非依存)。
import { describe, expect, it, vi } from 'vitest';
import { createGridStore, isCopiedRangeCurrent, resolveCopiedEdgeRowKeys } from './gridStore';
import { createInitialGridUiState } from './gridReducer';
import { gridActions } from './gridActions';

describe('createGridStore', () => {
  it('初期 state を返し、dispatch で reducer を適用して購読者へ通知する', () => {
    const store = createGridStore(createInitialGridUiState());
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    expect(store.getState().activeCell).toBeNull();

    store.dispatch(gridActions.activateCell({ row: 1, col: 2 }));
    expect(store.getState().activeCell).toEqual({ row: 1, col: 2 });
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    store.dispatch(gridActions.activateCell({ row: 0, col: 0 }));
    expect(store.getState().activeCell).toEqual({ row: 0, col: 0 });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('reducer が同一参照を返す no-op では state も購読者も変えない(useReducer の bail-out 相当)', () => {
    const initial = createInitialGridUiState();
    const reducer = vi.fn((state: typeof initial) => state);
    const store = createGridStore(initial, reducer);
    const listener = vi.fn();
    store.subscribe(listener);
    store.dispatch(gridActions.clearSelection());
    expect(reducer).toHaveBeenCalledTimes(1);
    expect(store.getState()).toBe(initial);
    expect(listener).not.toHaveBeenCalled();
  });

  it('通知中に unsubscribe / 再 dispatch しても残りの購読者へ届き、state は整合する', () => {
    const store = createGridStore(createInitialGridUiState());
    const seen: Array<number | undefined> = [];
    const unsubscribeA = store.subscribe(() => {
      seen.push(store.getState().activeCell?.row);
      unsubscribeA();
    });
    store.subscribe(() => {
      seen.push(store.getState().activeCell?.row);
    });
    store.dispatch(gridActions.activateCell({ row: 5, col: 0 }));
    store.dispatch(gridActions.activateCell({ row: 6, col: 0 }));
    // 1 回目: A(自身を解除)と B の両方、2 回目: B だけ。
    expect(seen).toEqual([5, 5, 6]);
  });
});

describe('view スライス(非依存化 ④-2)', () => {
  it('部分更新(値 / 関数)で新しいオブジェクトを作り、変化があったときだけ通知する', () => {
    const store = createGridStore(createInitialGridUiState());
    const listener = vi.fn();
    store.subscribe(listener);
    const initial = store.getViewState();
    expect(initial).toEqual({
      copiedRange: null,
      // 追加(作り直しの確認 N-1): 編集を始めるときのエディタの初期値。
      editorInitialValue: '',
      scrollTop: 0,
      viewportWidth: 0,
      viewportHeight: 0,
      hoveredRowIndex: null,
      hoveredColumnIndex: null,
      isCornerHovered: false,
    });

    store.setViewState({ scrollTop: 120, viewportHeight: 400 });
    expect(store.getViewState()).toMatchObject({ scrollTop: 120, viewportHeight: 400 });
    expect(store.getViewState()).not.toBe(initial);
    expect(listener).toHaveBeenCalledTimes(1);

    // 関数形は現在の view 全体を受け取る。
    store.setViewState((prev) => ({ hoveredRowIndex: prev.scrollTop > 100 ? 3 : null }));
    expect(store.getViewState().hoveredRowIndex).toBe(3);
    expect(listener).toHaveBeenCalledTimes(2);

    // 全フィールド同値なら参照も通知も変えない。
    const before = store.getViewState();
    store.setViewState({ scrollTop: 120 });
    store.setViewState(() => ({ hoveredRowIndex: 3 }));
    expect(store.getViewState()).toBe(before);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('view スライスの更新は uiState の参照を変えない(逆も同様)', () => {
    const store = createGridStore(createInitialGridUiState());
    const ui = store.getState();
    store.setViewState({ isCornerHovered: true });
    expect(store.getState()).toBe(ui);
    const view = store.getViewState();
    store.dispatch(gridActions.activateCell({ row: 0, col: 0 }));
    expect(store.getViewState()).toBe(view);
  });

  // 追加(motion-4 / M-3): コピー範囲は編集開始 / Esc(selection/clear)で消える(reducer の no-op でも)。
  it('copiedRange は edit/start と selection/clear で null になり、他のアクションでは残る', () => {
    const store = createGridStore(createInitialGridUiState());
    const listener = vi.fn();
    store.subscribe(listener);
    const copied = {
      selection: { type: 'cell' as const, range: { start: { row: 0, col: 0 }, end: { row: 1, col: 1 } } },
      view: { sort: null, filters: null, collapsedGroupKeys: null, viewRowCount: 2, columns: null },
    };
    store.setViewState({ copiedRange: copied });
    expect(store.getViewState().copiedRange).toBe(copied);
    // 選択なしの Esc = reducer は no-op だが copiedRange は消え、購読者へ通知される。
    listener.mockClear();
    store.dispatch(gridActions.clearSelection());
    expect(store.getViewState().copiedRange).toBeNull();
    expect(listener).toHaveBeenCalledTimes(1);
    store.setViewState({ copiedRange: copied });
    store.dispatch(gridActions.activateCell({ row: 1, col: 0 }));
    expect(store.getViewState().copiedRange).toBe(copied);
    store.dispatch(gridActions.startEdit({ row: 1, col: 0 }));
    expect(store.getViewState().copiedRange).toBeNull();
  });
});

describe('コピーの点線の範囲(2.9.0 / 総点検 V3-06)', () => {
  const modelOf = (keys: string[]) => ({ getRowCount: () => keys.length, getRowKey: (index: number) => keys[index] });
  const state = createInitialGridUiState();
  const view = {
    sort: state.sort,
    filters: state.filters,
    collapsedGroupKeys: state.collapsedGroupKeys,
    viewRowCount: 4,
    columns: [],
  };
  const selection = {
    type: 'cell' as const,
    range: { start: { row: 2, col: 0 }, end: { row: 1, col: 1 } },
  };
  const before = modelOf(['a', 'b', 'c', 'd']);
  const copied = { selection, view: { ...view, edgeRowKeys: resolveCopiedEdgeRowKeys({ selection }, before) } };

  it('範囲の先頭と末尾が同じ行なら描き、別の行に替わったら消す', () => {
    expect(copied.view.edgeRowKeys).toEqual(['c', 'b']);
    expect(isCopiedRangeCurrent(copied, view, before)).toBe(true);
    // 範囲の外の行だけが替わったときは残す。
    expect(isCopiedRangeCurrent(copied, view, modelOf(['x', 'b', 'c', 'y']))).toBe(true);
    // 行数は同じまま、上に 1 行入って下の行が消えた。
    expect(isCopiedRangeCurrent(copied, view, modelOf(['x', 'a', 'b', 'c']))).toBe(false);
  });

  it('列の範囲は行を見ない。行モデルを渡さなければ今までどおり', () => {
    const columns = { type: 'col' as const, startCol: 0, endCol: 1 };
    expect(resolveCopiedEdgeRowKeys({ selection: columns }, before)).toEqual([]);
    expect(isCopiedRangeCurrent(copied, view)).toBe(true);
  });
});