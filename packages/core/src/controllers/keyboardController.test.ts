// 追加(非依存化 ③-7): keyboardController のテストです(React 非依存で update / handleKeyDown を直接呼ぶ)。
//   hooks/useGridKeyboardInteractions.test.ts(特性テスト)と対になり、こちらは update 前の no-op・
//   グループ行の Enter・入力部品配下の無視を固定します。
// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { createKeyboardController, type KeyboardControllerArgs } from './keyboardController';
import { createInitialGridUiState } from '../model/gridReducer';
import { createGridStore } from '../model/gridStore';
import { gridActions, type GridUiAction } from '../model/gridActions';
import type { GridColumn, GridGroupRow, GridSelection, RowModel } from '../model/gridTypes.unbound';
import { ROW_DRAG_HANDLE_COLUMN_KEY } from '../logic/rowReorder';

type Row = { id: number; name: string };
const columns: GridColumn<Row>[] = [{ key: 'name', title: '名前', width: 100 }];
const rows: Row[] = [{ id: 1, name: 'a' }, { id: 2, name: 'b' }];

const makeArgs = (rowModel: RowModel<Row>) => {
  const dispatch = vi.fn<(a: GridUiAction) => void>();
  const args: KeyboardControllerArgs<Row> = {
    uiState: { ...createInitialGridUiState(), activeCell: { row: 0, col: 0 } },
    rowModel,
    visibleColumns: columns,
    readOnly: false,
    canEditCell: undefined,
    setEditorInitialValue: vi.fn(),
    dispatch,
    handleCopy: vi.fn(async () => {}),
    handleCellDoubleClick: vi.fn(),
    isWholeGridSelected: false,
    selectEntireGrid: vi.fn(),
    onUndo: vi.fn(),
    onRedo: vi.fn(),
    onClearSelection: vi.fn(),
    enableClearOnDelete: true,
    onToggleCheckboxCell: vi.fn(),
    onToggleGroup: vi.fn(),
  };
  return { args, dispatch };
};

const ev = (key: string, target: EventTarget | null = null) => ({
  key,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  isComposing: false,
  target,
  preventDefault: vi.fn(),
});

describe('keyboardController', () => {
  describe('行のチェックを Space で付け外しする(2.12.0 / WCAG 2.1.1)', () => {
    const model: RowModel<Row> = {
      getRowCount: () => rows.length,
      getRow: (i) => rows[i],
      getSourceIndex: (i) => i,
      getRowKey: (i) => rows[i].id,
    };
    const run = async (over: Partial<KeyboardControllerArgs<Row>>, key: object = {}, selection: GridSelection = null) => {
      const c = createKeyboardController<Row>();
      const { args } = makeArgs(model);
      const onToggleRowChecks = vi.fn(() => true);
      c.update({ ...args, onToggleRowChecks, ...over, uiState: { ...args.uiState, selection } });
      const event = { ...ev(' '), ...key };
      await c.handleKeyDown(event);
      return { toggled: onToggleRowChecks, event, args };
    };
    const cells = (endRow: number): GridSelection => ({ type: 'cell', range: { start: { row: 0, col: 0 }, end: { row: endRow, col: 0 } } });

    it('行ごと選んでいるとき・表の全体を選んでいるとき。セルの範囲だけなら今までどおり', async () => {
      const row = await run({}, {}, { type: 'row', startRow: 0, endRow: 1 });
      expect(row.toggled).toHaveBeenCalledWith([expect.objectContaining({ startRow: 0, endRow: 1 })], 0);
      expect(row.event.preventDefault).toHaveBeenCalled();
      expect((await run({ isWholeGridSelected: true }, {}, cells(1))).toggled).toHaveBeenCalledWith('all', 0);
      expect((await run({}, {}, cells(1))).toggled).not.toHaveBeenCalled();
      // 1 行 1 列だけの表は、セルを 1 つ選んだだけで全体になるので数えない。
      expect((await run({ isWholeGridSelected: true }, {}, cells(0))).toggled).not.toHaveBeenCalled();
      expect((await run({}, { ctrlKey: true }, { type: 'row', startRow: 0, endRow: 1 })).toggled).not.toHaveBeenCalled();
    });

    it('Shift+Space は、行を選ぶキーが先に使えばそちら。使わない表では今の行(セルの範囲の行)をそのまま', async () => {
      const taken = await run({ onShortcutKeyDown: () => true }, { shiftKey: true });
      expect(taken.toggled).not.toHaveBeenCalled();
      expect((await run({}, { shiftKey: true })).toggled).toHaveBeenCalledWith([{ startRow: 0, endRow: 0 }], 0);
      expect((await run({}, { shiftKey: true }, cells(1))).toggled).toHaveBeenCalledWith([{ startRow: 0, endRow: 1 }], 0);
    });

    it('付け外しできる行が無ければ(グループ行だけなど)、今までの Space の動きに渡す', async () => {
      const onToggleGroup = vi.fn();
      const grouped: RowModel<Row> = { ...model, getRow: () => undefined as never, getGroupRow: () => ({ groupKey: 'g' }) as GridGroupRow };
      const { event } = await run(
        { onToggleRowChecks: () => false, onToggleGroup, rowModel: grouped },
        {},
        { type: 'row', startRow: 0, endRow: 0 },
      );
      expect(onToggleGroup).toHaveBeenCalledWith('g');
      expect(event.preventDefault).toHaveBeenCalled();
    });
  });

  it('update 前は何もしない', async () => {
    const c = createKeyboardController<Row>();
    await expect(c.handleKeyDown(ev('ArrowDown'))).resolves.toBeUndefined();
  });

  it('グループ行の Enter は onToggleGroup、入力部品配下のキーは無視', async () => {
    const c = createKeyboardController<Row>();
    const rowModel: RowModel<Row> = {
      getRow: (i) => rows[i],
      getRowCount: () => rows.length,
      getSourceIndex: (i) => i,
      getRowKey: (i) => rows[i]?.id ?? i,
      getGroupRow: (i) =>
        i === 0
          ? ({ groupKey: 'g1', label: 'G', level: 0, leafCount: 1, aggregates: {} } as unknown as GridGroupRow)
          : undefined,
    };
    const t = makeArgs(rowModel);
    c.update(t.args);
    await c.handleKeyDown(ev('Enter'));
    expect(t.args.onToggleGroup).toHaveBeenCalledWith('g1');
    expect(t.args.handleCellDoubleClick).not.toHaveBeenCalled();

    const input = document.createElement('input');
    document.body.appendChild(input);
    await c.handleKeyDown(ev('ArrowDown', input));
    expect(t.dispatch).not.toHaveBeenCalled();
    input.remove();
  });

  // 追加(1.0.1 / 実アプリの総点検 AP-16): 編集できないセルでも Space の既定の動作(ページのスクロール)を止める。
  it('編集できないセルとアクティブセルが無いときの Space はページをスクロールさせない(AP-16)', async () => {
    const c = createKeyboardController<Row>();
    const rowModel: RowModel<Row> = {
      getRow: (i) => rows[i],
      getRowCount: () => rows.length,
      getSourceIndex: (i) => i,
      getRowKey: (i) => rows[i]?.id ?? i,
    };
    const t = makeArgs(rowModel);
    c.update({ ...t.args, readOnly: true });
    const space = ev(' ');
    await c.handleKeyDown(space);
    expect(space.preventDefault).toHaveBeenCalled();
    expect(t.dispatch).not.toHaveBeenCalled();

    c.update({ ...t.args, uiState: createInitialGridUiState() });
    const noCell = ev(' ');
    await c.handleKeyDown(noCell);
    expect(noCell.preventDefault).toHaveBeenCalled();
  });

  it('Alt+Shift+← / → は列を動かす。動かせない列ではふつうの矢印(範囲を広げる)のまま(2.12.0)', async () => {
    const c = createKeyboardController<Row>();
    const rowModel: RowModel<Row> = {
      getRow: (i) => rows[i],
      getRowCount: () => rows.length,
      getSourceIndex: (i) => i,
      getRowKey: (i) => rows[i]?.id ?? i,
    };
    const t = makeArgs(rowModel);
    const onMoveColumn = vi.fn(() => true);
    c.update({ ...t.args, onMoveColumn });
    const right = { ...ev('ArrowRight'), altKey: true, shiftKey: true };
    await c.handleKeyDown(right);
    expect(onMoveColumn).toHaveBeenCalledWith(t.args.uiState.activeCell, 'right');
    expect(right.preventDefault).toHaveBeenCalled();
    expect(t.dispatch).not.toHaveBeenCalled();
    // Ctrl / ⌘ が付いたもの、Shift か Alt だけのものは別のキー。
    for (const keys of [{ altKey: true, shiftKey: true, ctrlKey: true }, { altKey: true }, { shiftKey: true }]) {
      await c.handleKeyDown({ ...ev('ArrowLeft'), ...keys });
    }
    expect(onMoveColumn).toHaveBeenCalledTimes(1);

    t.dispatch.mockClear();
    onMoveColumn.mockReturnValue(false);
    await c.handleKeyDown({ ...ev('ArrowRight'), altKey: true, shiftKey: true });
    expect(onMoveColumn).toHaveBeenCalledTimes(2);
    expect(t.dispatch).toHaveBeenCalled();
  });

  it('Tab / Shift+Tab: 列の端では preventDefault せずフォーカスを外へ出す(監査 C-5)', async () => {
    const twoColumns: GridColumn<Row>[] = [
      { key: 'id', title: 'ID', width: 60 },
      { key: 'name', title: '名前', width: 100 },
    ];
    const rowModel: RowModel<Row> = {
      getRow: (i) => rows[i],
      getRowCount: () => rows.length,
      getSourceIndex: (i) => i,
      getRowKey: (i) => rows[i]?.id ?? i,
    };
    const c = createKeyboardController<Row>();
    const t = makeArgs(rowModel);
    const at = (col: number) =>
      c.update({
        ...t.args,
        visibleColumns: twoColumns,
        uiState: { ...t.args.uiState, activeCell: { row: 1, col } },
      });

    // 先頭列で Tab → 右へ移動(既定動作は抑止)
    at(0);
    const tab = ev('Tab');
    await c.handleKeyDown(tab);
    expect(tab.preventDefault).toHaveBeenCalled();
    expect(t.dispatch).toHaveBeenCalled();

    // 最終列で Tab → 何もしない(既定の Tab 移動でグリッド外へ)
    t.dispatch.mockClear();
    at(1);
    const tabAtEnd = ev('Tab');
    await c.handleKeyDown(tabAtEnd);
    expect(tabAtEnd.preventDefault).not.toHaveBeenCalled();
    expect(t.dispatch).not.toHaveBeenCalled();

    // 先頭列で Shift+Tab → 何もしない / 最終列で Shift+Tab → 左へ移動
    at(0);
    const shiftTabAtStart = { ...ev('Tab'), shiftKey: true };
    await c.handleKeyDown(shiftTabAtStart);
    expect(shiftTabAtStart.preventDefault).not.toHaveBeenCalled();
    expect(t.dispatch).not.toHaveBeenCalled();
    at(1);
    const shiftTab = { ...ev('Tab'), shiftKey: true };
    await c.handleKeyDown(shiftTab);
    expect(shiftTab.preventDefault).toHaveBeenCalled();
    expect(t.dispatch).toHaveBeenCalled();
  });

  // 追加(1.0.2 / 2026-11-09 実アプリの総点検 F-04): 先頭のデータ列の Shift+Tab は行ドラッグのハンドル列(合成列)に止まらず外へ。
  it('Shift+Tab: 先頭の端は操作用の合成列を飛ばした最初の列(F-04)', async () => {
    const withHandle: GridColumn<Row>[] = [
      { key: ROW_DRAG_HANDLE_COLUMN_KEY, title: '', width: 28 },
      { key: 'id', title: 'ID', width: 60 },
      { key: 'name', title: '名前', width: 100 },
    ];
    const rowModel: RowModel<Row> = {
      getRow: (i) => rows[i],
      getRowCount: () => rows.length,
      getSourceIndex: (i) => i,
      getRowKey: (i) => rows[i]?.id ?? i,
    };
    const c = createKeyboardController<Row>();
    const t = makeArgs(rowModel);
    const at = (col: number) =>
      c.update({ ...t.args, visibleColumns: withHandle, uiState: { ...t.args.uiState, activeCell: { row: 1, col } } });
    at(1);
    const shiftTab = { ...ev('Tab'), shiftKey: true };
    await c.handleKeyDown(shiftTab);
    expect(shiftTab.preventDefault).not.toHaveBeenCalled();
    expect(t.dispatch).not.toHaveBeenCalled();
    at(2);
    const shiftTabFromName = { ...ev('Tab'), shiftKey: true };
    await c.handleKeyDown(shiftTabFromName);
    expect(shiftTabFromName.preventDefault).toHaveBeenCalled();
    expect(t.dispatch).toHaveBeenCalled();
  });

  it('Ctrl/Cmd+F: openFind が渡されたときだけ横取りして開く(F-2)。未指定ならブラウザ標準の検索へ', async () => {
    const rowModel: RowModel<Row> = {
      getRow: (i) => rows[i],
      getRowCount: () => rows.length,
      getSourceIndex: (i) => i,
      getRowKey: (i) => rows[i]?.id ?? i,
    };
    const c = createKeyboardController<Row>();
    const t = makeArgs(rowModel);
    const openFind = vi.fn();
    c.update({ ...t.args, openFind });
    const ctrlF = { ...ev('f'), ctrlKey: true };
    await c.handleKeyDown(ctrlF);
    expect(ctrlF.preventDefault).toHaveBeenCalled();
    expect(openFind).toHaveBeenCalledTimes(1);
    const metaF = { ...ev('F'), metaKey: true };
    await c.handleKeyDown(metaF);
    expect(openFind).toHaveBeenCalledTimes(2);
    // openFind なし(find 無効 / shortcut: false)では preventDefault しない。
    c.update({ ...t.args, openFind: undefined });
    const plain = { ...ev('f'), ctrlKey: true };
    await c.handleKeyDown(plain);
    expect(plain.preventDefault).not.toHaveBeenCalled();
  });

  it('Ctrl+H: openFindReplace が渡されたときだけ横取りして開く(1.12.0)。⌘+H は macOS に譲る', async () => {
    const rowModel: RowModel<Row> = {
      getRow: (i) => rows[i],
      getRowCount: () => rows.length,
      getSourceIndex: (i) => i,
      getRowKey: (i) => rows[i]?.id ?? i,
    };
    const c = createKeyboardController<Row>();
    const t = makeArgs(rowModel);
    const openFindReplace = vi.fn();
    c.update({ ...t.args, openFindReplace });
    const ctrlH = { ...ev('h'), ctrlKey: true };
    await c.handleKeyDown(ctrlH);
    expect(ctrlH.preventDefault).toHaveBeenCalled();
    expect(openFindReplace).toHaveBeenCalledTimes(1);
    const metaH = { ...ev('h'), metaKey: true };
    await c.handleKeyDown(metaH);
    expect(metaH.preventDefault).not.toHaveBeenCalled();
    expect(openFindReplace).toHaveBeenCalledTimes(1);
    c.update({ ...t.args, openFindReplace: undefined });
    const off = { ...ev('h'), ctrlKey: true };
    await c.handleKeyDown(off);
    expect(off.preventDefault).not.toHaveBeenCalled();
  });

  it('Shift+F10 / メニューキー: openContextMenu がアクティブセルで開けたときだけ横取りする(AP-33)', async () => {
    const rowModel: RowModel<Row> = {
      getRow: (i) => rows[i],
      getRowCount: () => rows.length,
      getSourceIndex: (i) => i,
      getRowKey: (i) => rows[i]?.id ?? i,
    };
    const c = createKeyboardController<Row>();
    const t = makeArgs(rowModel);
    const openContextMenu = vi.fn(() => true);
    c.update({ ...t.args, openContextMenu });
    const shiftF10 = { ...ev('F10'), shiftKey: true };
    await c.handleKeyDown(shiftF10);
    expect(shiftF10.preventDefault).toHaveBeenCalled();
    expect(openContextMenu).toHaveBeenCalledWith({ row: 0, col: 0 });
    const menuKey = ev('ContextMenu');
    await c.handleKeyDown(menuKey);
    expect(menuKey.preventDefault).toHaveBeenCalled();
    expect(openContextMenu).toHaveBeenCalledTimes(2);
    // F10 だけ・Ctrl 付きは対象外。
    await c.handleKeyDown(ev('F10'));
    await c.handleKeyDown({ ...ev('ContextMenu'), ctrlKey: true });
    expect(openContextMenu).toHaveBeenCalledTimes(2);
    // 開けなかった(項目が無い等)ときはブラウザの既定のまま。
    const closed = vi.fn(() => false);
    c.update({ ...t.args, openContextMenu: closed });
    const notOpened = { ...ev('F10'), shiftKey: true };
    await c.handleKeyDown(notOpened);
    expect(closed).toHaveBeenCalledTimes(1);
    expect(notOpened.preventDefault).not.toHaveBeenCalled();
    // アクティブセルが無いときは呼ばない。
    c.update({ ...t.args, uiState: { ...t.args.uiState, activeCell: null }, openContextMenu: closed });
    await c.handleKeyDown({ ...ev('F10'), shiftKey: true });
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('getUiState を渡すと、update を挟まずに続けたキー操作もイベントの時点の状態から動く(Solid 版 段階 0-1)', async () => {
    const many: Row[] = Array.from({ length: 10 }, (_, i) => ({ id: i + 1, name: `r${i}` }));
    const rowModel: RowModel<Row> = {
      getRow: (i) => many[i],
      getRowCount: () => many.length,
      getSourceIndex: (i) => i,
      getRowKey: (i) => many[i]?.id ?? i,
    };
    const store = createGridStore({ ...createInitialGridUiState(), activeCell: { row: 0, col: 0 } });
    const live = createKeyboardController<Row>();
    const base = makeArgs(rowModel).args;
    const selectEntireGrid = vi.fn(() => {
      store.dispatch(gridActions.startSelection({ row: 0, col: 0 }));
      store.dispatch(gridActions.updateSelection({ row: many.length - 1, col: 0 }));
      store.dispatch(gridActions.endSelection());
    });
    // update は 1 回だけ(描き直しが追いつかない間に続けて押した形)。
    live.update({ ...base, uiState: store.getState(), getUiState: store.getState, dispatch: store.dispatch, selectEntireGrid });
    await live.handleKeyDown(ev('ArrowDown'));
    await live.handleKeyDown(ev('ArrowDown'));
    await live.handleKeyDown(ev('ArrowDown'));
    expect(store.getState().activeCell).toEqual({ row: 3, col: 0 });
    // Ctrl+A を 2 回: 1 回目で全体を選び、2 回目は(今の状態が全選択なので)外す。
    await live.handleKeyDown({ ...ev('a'), ctrlKey: true });
    expect(selectEntireGrid).toHaveBeenCalledTimes(1);
    await live.handleKeyDown({ ...ev('a'), ctrlKey: true });
    expect(selectEntireGrid).toHaveBeenCalledTimes(1);
    expect(store.getState().selection).toBeNull();

    // getUiState が無いときは今までどおり update で受けた uiState(3 回押しても 1 行)。
    const stale = createGridStore({ ...createInitialGridUiState(), activeCell: { row: 0, col: 0 } });
    const legacy = createKeyboardController<Row>();
    legacy.update({ ...base, uiState: stale.getState(), dispatch: stale.dispatch });
    await legacy.handleKeyDown(ev('ArrowDown'));
    await legacy.handleKeyDown(ev('ArrowDown'));
    await legacy.handleKeyDown(ev('ArrowDown'));
    expect(stale.getState().activeCell).toEqual({ row: 1, col: 0 });
  });

  it('描いた時点で編集中なら、store が編集を終えていても同じ keydown は扱わない(custom エディタの確定が上がってきた形)', async () => {
    const two: Row[] = [
      { id: 1, name: 'a' },
      { id: 2, name: 'b' },
    ];
    const rowModel: RowModel<Row> = {
      getRow: (i) => two[i],
      getRowCount: () => two.length,
      getSourceIndex: (i) => i,
      getRowKey: (i) => two[i]?.id ?? i,
    };
    // custom エディタが keydown の中で ctx.commit を呼び、store はもう編集を終えて下のセルへ動いた。
    const store = createGridStore({ ...createInitialGridUiState(), activeCell: { row: 1, col: 0 } });
    const c = createKeyboardController<Row>();
    const { args } = makeArgs(rowModel);
    const rendered = { ...createInitialGridUiState(), activeCell: { row: 0, col: 0 }, editingCell: { row: 0, col: 0 } };
    c.update({ ...args, uiState: rendered, getUiState: store.getState, dispatch: store.dispatch });
    const enter = ev('Enter');
    await c.handleKeyDown(enter);
    await c.handleKeyDown(ev('Escape'));
    expect(args.handleCellDoubleClick).not.toHaveBeenCalled();
    expect(enter.preventDefault).not.toHaveBeenCalled();
    expect(store.getState().activeCell).toEqual({ row: 1, col: 0 });
    // 描き直した後(描いた時点も今も編集していない)は扱う。
    c.update({ ...args, uiState: store.getState(), getUiState: store.getState, dispatch: store.dispatch });
    await c.handleKeyDown(ev('Enter'));
    expect(args.handleCellDoubleClick).toHaveBeenCalledTimes(1);
  });

  // 追加(1.3.0 / Solid 版の品質の段 2 S12-05): 端の固定列へ移るキーは、中央の横のスクロールもその端へ戻す(Excel と同じ)。
  it('Ctrl+Home / Home / Ctrl+← で左の固定列へ移ると横のスクロールは左端、End で右の固定列へ移ると右端、PageDown は動かさない', async () => {
    const pinnedColumns: GridColumn<Row>[] = [
      { key: 'id', title: 'ID', width: 60, pinned: 'left' },
      { key: 'name', title: '名前', width: 100 },
      { key: 'memo', title: 'メモ', width: 100 },
      { key: 'total', title: '計', width: 80, pinned: 'right' },
    ];
    const rowModel: RowModel<Row> = {
      getRow: (i) => rows[i],
      getRowCount: () => rows.length,
      getSourceIndex: (i) => i,
      getRowKey: (i) => rows[i]?.id ?? i,
    };
    const element = { scrollLeft: 500, scrollWidth: 2000, clientWidth: 600 } as unknown as HTMLElement;
    const c = createKeyboardController<Row>();
    const t = makeArgs(rowModel);
    const store = createGridStore(createInitialGridUiState());
    const press = async (key: string, mods: { ctrlKey?: boolean } = {}) => {
      await c.handleKeyDown({ ...ev(key), ...mods });
    };
    c.update({
      ...t.args,
      visibleColumns: pinnedColumns,
      uiState: store.getState(),
      getUiState: store.getState,
      dispatch: store.dispatch,
      scrollContainerRef: { current: element },
    });
    store.dispatch(gridActions.activateCell({ row: 1, col: 2 }));
    await press('Home', { ctrlKey: true });
    expect(store.getState().activeCell).toEqual({ row: 0, col: 0 });
    expect(element.scrollLeft).toBe(0);
    element.scrollLeft = 500;
    store.dispatch(gridActions.activateCell({ row: 1, col: 2 }));
    await press('ArrowLeft', { ctrlKey: true });
    expect(element.scrollLeft).toBe(0);
    element.scrollLeft = 500;
    await press('End');
    expect(store.getState().activeCell).toEqual({ row: 1, col: 3 });
    expect(element.scrollLeft).toBe(1400);
    // 端の列へ移すキーでないとき(PageDown)と、移った先が固定でない列のときは動かさない。
    element.scrollLeft = 500;
    await press('PageDown');
    expect(element.scrollLeft).toBe(500);
  });
});

describe('見出しのフィルター欄へ(1.17.0)', () => {
  const rowModel: RowModel<Row> = {
    getRow: (i) => rows[i],
    getRowCount: () => rows.length,
    getSourceIndex: (i) => i,
    getRowKey: (i) => rows[i]?.id ?? i,
  };
  it('最初の行の ↑ だけ欄へ移す(Shift / 2 行目 / 欄の無い列は今までどおり)', async () => {
    const c = createKeyboardController<Row>();
    const onArrowUpFromFirstRow = vi.fn((cell: { row: number; col: number } | null) => cell?.col === 0);
    const t = makeArgs(rowModel);
    c.update({ ...t.args, onArrowUpFromFirstRow });
    await c.handleKeyDown(ev('ArrowUp'));
    expect(onArrowUpFromFirstRow).toHaveBeenCalledWith({ row: 0, col: 0 });
    expect(t.dispatch).not.toHaveBeenCalled();

    await c.handleKeyDown({ ...ev('ArrowUp'), shiftKey: true });
    expect(onArrowUpFromFirstRow).toHaveBeenCalledTimes(1);

    c.update({ ...t.args, uiState: { ...t.args.uiState, activeCell: { row: 1, col: 0 } }, onArrowUpFromFirstRow });
    await c.handleKeyDown(ev('ArrowUp'));
    expect(onArrowUpFromFirstRow).toHaveBeenCalledTimes(1);
    expect(t.dispatch).toHaveBeenCalledWith(gridActions.activateCell({ row: 0, col: 0 }));
  });
  it('行が 0 件のときはアクティブセルが無くても ↑ で欄へ(1.17.0 の実アプリの点検 HF1-02 / HF3-03)', async () => {
    const empty: RowModel<Row> = { getRow: (i) => rows[i]!, getRowCount: () => 0, getSourceIndex: (i) => i, getRowKey: (i) => i };
    const c = createKeyboardController<Row>();
    const onArrowUpFromFirstRow = vi.fn(() => true);
    const t = makeArgs(empty);
    c.update({ ...t.args, uiState: { ...t.args.uiState, activeCell: null }, onArrowUpFromFirstRow });
    await c.handleKeyDown(ev('ArrowUp'));
    expect(onArrowUpFromFirstRow).toHaveBeenCalledWith(null);
    // 行があるのにアクティブセルが無いときは呼ばない。
    const c2 = createKeyboardController<Row>();
    const t2 = makeArgs(rowModel);
    const other = vi.fn(() => true);
    c2.update({ ...t2.args, uiState: { ...t2.args.uiState, activeCell: null }, onArrowUpFromFirstRow: other });
    await c2.handleKeyDown(ev('ArrowUp'));
    expect(other).not.toHaveBeenCalled();
  });

  // 追加(1.18.0 / 画面で書けるメモ): Shift+F2 はメモの画面(開いたら編集は始めない)。開かなければ今までどおり F2 と同じ。
  it('Shift+F2 はメモを開く口へ、開かなければ編集を始める', async () => {
    const rowModel: RowModel<Row> = {
      getRow: (i) => rows[i],
      getRowCount: () => rows.length,
      getSourceIndex: (i) => i,
      getRowKey: (i) => rows[i]?.id ?? i,
    };
    const c = createKeyboardController<Row>();
    const t = makeArgs(rowModel);
    const onOpenCellNote = vi.fn(() => true);
    c.update({ ...t.args, onOpenCellNote });
    await c.handleKeyDown({ ...ev('F2'), shiftKey: true });
    expect(onOpenCellNote).toHaveBeenCalledWith({ row: 0, col: 0 });
    expect(t.args.handleCellDoubleClick).not.toHaveBeenCalled();
    // ただの F2 はメモを開かない。
    await c.handleKeyDown(ev('F2'));
    expect(onOpenCellNote).toHaveBeenCalledTimes(1);
    expect(t.args.handleCellDoubleClick).toHaveBeenCalledTimes(1);
    // メモを開けないセル(false)は F2 と同じ。
    onOpenCellNote.mockReturnValue(false);
    await c.handleKeyDown({ ...ev('F2'), shiftKey: true });
    expect(t.args.handleCellDoubleClick).toHaveBeenCalledTimes(2);
  });

  // 追加(2.10.0 / カード表示): カードの間のキー(onCardKeyDown)。
  describe('カード表示(onCardKeyDown)', () => {
    const rowModel: RowModel<Row> = {
      getRow: (i) => rows[i],
      getRowCount: () => rows.length,
      getSourceIndex: (i) => i,
      getRowKey: (i) => rows[i]?.id ?? i,
    };

    it('カードのキーで済んだら表のキー操作をしない。済まなければ表のキー操作へ', async () => {
      const c = createKeyboardController<Row>();
      const t = makeArgs(rowModel);
      const onCardKeyDown = vi.fn((event: { key: string }) => event.key === 'Enter');
      c.update({ ...t.args, onCardKeyDown });
      await c.handleKeyDown(ev('Enter'));
      expect(onCardKeyDown).toHaveBeenCalledWith(expect.objectContaining({ key: 'Enter' }), 0);
      expect(t.args.handleCellDoubleClick).not.toHaveBeenCalled();
      expect(t.dispatch).not.toHaveBeenCalled();
      await c.handleKeyDown(ev('ArrowDown'));
      expect(t.dispatch.mock.calls.at(-1)?.[0]).toMatchObject({ type: 'cell/activate', cell: { row: 1 } });
    });

    it('Home / End は先頭 / 末尾の行へ(列は見えていないので動かさない)', async () => {
      const c = createKeyboardController<Row>();
      const t = makeArgs(rowModel);
      c.update({ ...t.args, onCardKeyDown: () => false });
      await c.handleKeyDown(ev('End'));
      expect(t.dispatch.mock.calls.at(-1)?.[0]).toMatchObject({ cell: { row: 1 } });
      // 渡さない表では今までどおり列の端へ(1 列なので動かない)。
      const plain = makeArgs(rowModel);
      c.update(plain.args);
      await c.handleKeyDown(ev('End'));
      expect(plain.dispatch.mock.calls.at(-1)?.[0]).not.toMatchObject({ cell: { row: 1 } });
    });
  });
});