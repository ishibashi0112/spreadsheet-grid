// 追加(1.20.0 / 行単位の編集 editMode: 'row' と validateRow): 行の編集のコントローラ(engine/rowEditController)のテストです。
//   編集中の行は「元の行 + 直した欄」を重ねて見せること・エディタの確定の行き先(Enter = 保存、Tab = 次の欄、最後の欄の Tab =
//   帯)・保存(onRowsChange 1 回 / serverSide の書き戻し 1 回 / 変わっていなければ書かない)・取消・検査を通らないときに保存しない
//   こと・まとめて書く操作の包み・元に戻すの止め・表の外 / ほかの行を押したときの保存を固定します。
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGridStore } from '../model/gridStore';
import { createInitialGridUiState } from '../model/gridReducer';
import { gridActions } from '../model/gridActions';
import type { CellCoord, GridColumn, RowModel } from '../model/gridTypes.unbound';
import type { ServerSideCellEditInput } from '../logic/serverSideEdits';
import {
  createRowEditController,
  formatRowValidationSkipped,
  ROW_EDIT_BUTTON_ATTRIBUTE,
  type RowEditControllerArgs,
  type RowEditStartParams,
  type RowEditStopParams,
} from './rowEditController';
import { createInertRowEditController } from './features';

type Row = { id: number; name: string; qty: number; memo: string; code: string };

const columns: GridColumn<Row>[] = [
  { key: 'name', title: '名前', width: 80, editor: { type: 'text' } },
  { key: 'qty', title: '数量', width: 80, editor: { type: 'number' } },
  { key: 'code', title: 'コード', width: 80 },
  { key: 'memo', title: 'メモ', width: 80, editor: { type: 'text' } },
];

const makeRows = (): Row[] => [
  { id: 1, name: 'a', qty: 1, memo: '', code: 'A' },
  { id: 2, name: 'b', qty: 2, memo: '', code: 'B' },
  { id: 3, name: 'c', qty: 3, memo: '', code: 'C' },
];

const baseModel = (rows: readonly Row[], order?: readonly number[]): RowModel<Row> => {
  const map = order ?? rows.map((_, i) => i);
  return {
    getRow: (i) => (map[i] === undefined ? undefined : rows[map[i] as number]) as Row,
    getRowCount: () => map.length,
    getSourceIndex: (i) => map[i],
    getRowKey: (i) => (map[i] === undefined ? i : (rows[map[i] as number]?.id ?? i)),
  };
};

// 名前は必須・数量は 0 以上。
const validateRow = (row: Row) => ({
  name: row.name === '' ? '名前は必須です' : undefined,
  qty: row.qty < 0 ? '0 以上にしてください' : undefined,
});

type SetupOptions = Partial<RowEditControllerArgs<Row>> & { order?: number[] };

const setup = (options: SetupOptions = {}) => {
  const { order: initialOrder, ...overrides } = options;
  const store = createGridStore(createInitialGridUiState());
  const controller = createRowEditController<Row>();
  const root = document.createElement('div');
  root.tabIndex = 0;
  document.body.appendChild(root);
  const outside = document.createElement('button');
  document.body.appendChild(outside);
  let rows = makeRows();
  let order = initialOrder;
  let extra: Partial<RowEditControllerArgs<Row>> = {};
  const commitRows = vi.fn<(next: Row[]) => void>();
  const activate = (cell: CellCoord) => {
    store.dispatch(gridActions.startSelection(cell));
    store.dispatch(gridActions.endSelection());
    store.dispatch(gridActions.activateCell(cell));
  };
  const startEdit = vi.fn((cell: CellCoord) => {
    activate(cell);
    store.dispatch(gridActions.startEdit(cell));
    return true;
  });
  const cancelEditor = vi.fn(() => store.dispatch(gridActions.stopEdit()));
  const flushEditor = vi.fn(() => {
    store.dispatch(gridActions.stopEdit());
    return true;
  });
  const onRowEditStart = vi.fn<(params: RowEditStartParams<Row>) => void>();
  const onRowEditStop = vi.fn<(params: RowEditStopParams<Row>) => void>();
  const args = (): RowEditControllerArgs<Row> => ({
    enabled: true,
    uiState: store.getState(),
    getUiState: store.getState,
    rows,
    rowModel: baseModel(rows, order),
    visibleColumns: columns,
    columns,
    validateRow,
    rowKeyGetter: (row) => row.id,
    commitRows,
    dispatch: store.dispatch,
    gridRootRef: { current: root },
    startEdit,
    flushEditor,
    cancelEditor,
    onRowEditStart,
    onRowEditStop,
    ...overrides,
    ...extra,
  });
  controller.attach(root);
  controller.update(args());
  const update = () => controller.update(args());
  const setExtra = (next: Partial<RowEditControllerArgs<Row>>) => {
    extra = next;
    update();
  };
  const setRows = (next: Row[], nextOrder?: number[]) => {
    rows = next;
    order = nextOrder;
    update();
  };
  // 欄を開く(エディタが開いた = 描いた後の update まで)。
  const open = (cell: CellCoord) => {
    startEdit(cell);
    update();
  };
  const model = () => controller.wrapRowModel(baseModel(rows, order), true);
  // キーを配っている途中に呼ぶ(エディタの keydown の中の確定と同じ)。
  const duringKey = <R,>(init: KeyboardEventInit, fn: () => R): R => {
    let result: R | undefined;
    const listener = () => {
      result = fn();
    };
    root.addEventListener('keydown', listener);
    root.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }));
    root.removeEventListener('keydown', listener);
    return result as R;
  };
  return {
    store,
    controller,
    root,
    outside,
    commitRows,
    startEdit,
    cancelEditor,
    flushEditor,
    onRowEditStart,
    onRowEditStop,
    update,
    setExtra,
    setRows,
    open,
    model,
    duringKey,
    activate,
    rows: () => rows,
  };
};

let rafCallbacks: FrameRequestCallback[] = [];
beforeEach(() => {
  rafCallbacks = [];
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    rafCallbacks.push(cb);
    return rafCallbacks.length;
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

const flushMicrotasks = () => new Promise<void>((resolve) => queueMicrotask(resolve));
const nameCol = columns[0] as GridColumn<Row>;
const qtyCol = columns[1] as GridColumn<Row>;
const memoCol = columns[3] as GridColumn<Row>;

describe('行の編集の始まりと下書き', () => {
  it('エディタが開いたら行の編集を始め、onRowEditStart を通しの番号で呼ぶ', async () => {
    const t = setup();
    t.open({ row: 1, col: 0 });
    expect(t.controller.isEditing()).toBe(true);
    await flushMicrotasks();
    expect(t.onRowEditStart).toHaveBeenCalledWith({ row: t.rows()[1], rowKey: 2, rowIndex: 1 });
    expect(t.controller.getSnapshot()).toMatchObject({ rowKey: 2, viewRow: 1, changed: false, messages: [] });
  });

  it('欄の確定は下書きへ書き、rows は変えない。包んだ行モデルは下書きを見せる', () => {
    const t = setup();
    t.open({ row: 0, col: 0 });
    const outcome = t.controller.commitField({ row: 0, col: 0 }, nameCol, 'z', 'right', undefined);
    // 次の編集できる欄(コードは編集できないので飛ばさない = 列の editor が無くても readOnly でなければ書ける)。
    expect(outcome).toEqual({ type: 'field', cell: { row: 0, col: 1 }, select: true });
    expect(t.commitRows).not.toHaveBeenCalled();
    expect(t.rows()[0]?.name).toBe('a');
    expect(t.model().getRow(0)).toMatchObject({ name: 'z', qty: 1 });
    expect(t.model().getRow(1)).toBe(t.rows()[1]);
    expect(t.controller.getSnapshot()).toMatchObject({ changed: true });
  });

  it('元の値へ打ち直したら直しを消す(変わっていない)', () => {
    const t = setup();
    t.open({ row: 0, col: 0 });
    t.controller.commitField({ row: 0, col: 0 }, nameCol, 'z', undefined, undefined);
    t.controller.commitField({ row: 0, col: 0 }, nameCol, 'a', undefined, undefined);
    expect(t.model().getRow(0)).toBe(t.rows()[0]);
    expect(t.controller.getSnapshot()?.changed).toBe(false);
  });

  it('包んだ行モデルは元の行モデルが同じなら同じオブジェクト(active でなければ元のまま)', () => {
    const t = setup();
    const base = baseModel(t.rows());
    expect(t.controller.wrapRowModel(base, true)).toBe(t.controller.wrapRowModel(base, true));
    expect(t.controller.wrapRowModel(base, false)).toBe(base);
  });

  it('編集の間に外から変わった直していない欄は外の値を見せ、保存でも残す', () => {
    const t = setup();
    t.open({ row: 0, col: 0 });
    t.controller.commitField({ row: 0, col: 0 }, nameCol, 'z', undefined, undefined);
    const next = t.rows().slice();
    next[0] = { ...(next[0] as Row), memo: '外' };
    t.setRows(next);
    expect(t.model().getRow(0)).toMatchObject({ name: 'z', memo: '外' });
    expect(t.controller.stopRowEdit()).toBe(true);
    expect(t.commitRows).toHaveBeenCalledTimes(1);
    expect(t.commitRows.mock.calls[0]?.[0][0]).toMatchObject({ name: 'z', memo: '外' });
  });
});

describe('エディタの確定の行き先', () => {
  it('Enter は保存(onRowsChange 1 回・下書きをその行へ)', async () => {
    const t = setup();
    t.open({ row: 1, col: 1 });
    const outcome = t.duringKey({ key: 'Enter' }, () => t.controller.commitField({ row: 1, col: 1 }, qtyCol, '9', 'down', undefined));
    expect(outcome).toEqual({ type: 'saved' });
    expect(t.commitRows).toHaveBeenCalledTimes(1);
    const written = t.commitRows.mock.calls[0]?.[0] as Row[];
    expect(written[1]).toMatchObject({ id: 2, qty: 9 });
    expect(written[0]).toBe(t.rows()[0]);
    expect(t.controller.isEditing()).toBe(false);
    await flushMicrotasks();
    expect(t.onRowEditStop).toHaveBeenCalledWith(expect.objectContaining({ rowKey: 2, reason: 'save', changed: true }));
  });

  // 追加(2.0.1 / SS-6): 確定で保存するときは、行を書く直前に editController の関数を呼びます(再入抑止とフォーカスの移動)。
  it('Enter の保存は書く直前に beforeSaveWrite を呼ぶ(書かない・検査を通らないときは呼ばない)', () => {
    const order: string[] = [];
    const t = setup();
    t.commitRows.mockImplementation(() => order.push('commitRows'));
    t.open({ row: 1, col: 1 });
    t.duringKey({ key: 'Enter' }, () =>
      t.controller.commitField({ row: 1, col: 1 }, qtyCol, '9', 'down', undefined, () => order.push('beforeSaveWrite')),
    );
    expect(order).toEqual(['beforeSaveWrite', 'commitRows']);
    // 値が変わっていない保存(書かない)。
    const hook = vi.fn();
    const u = setup();
    u.open({ row: 1, col: 1 });
    u.duringKey({ key: 'Enter' }, () => u.controller.commitField({ row: 1, col: 1 }, qtyCol, '2', 'down', undefined, hook));
    expect(u.commitRows).not.toHaveBeenCalled();
    expect(hook).not.toHaveBeenCalled();
  });

  it('値が変わっていなければ保存しても書かない', async () => {
    const t = setup();
    t.open({ row: 1, col: 1 });
    t.duringKey({ key: 'Enter' }, () => t.controller.commitField({ row: 1, col: 1 }, qtyCol, '2', 'down', undefined));
    expect(t.commitRows).not.toHaveBeenCalled();
    await flushMicrotasks();
    expect(t.onRowEditStop).toHaveBeenCalledWith(expect.objectContaining({ reason: 'save', changed: false }));
  });

  it('Tab は次の欄、Shift+Tab は前の欄、最後の欄の Tab は帯の「保存」、最初の欄の Shift+Tab は帯の「取消」', () => {
    const t = setup();
    t.open({ row: 0, col: 1 });
    expect(t.duringKey({ key: 'Tab' }, () => t.controller.commitField({ row: 0, col: 1 }, qtyCol, '1', 'right', undefined))).toEqual({
      type: 'field',
      cell: { row: 0, col: 2 },
      select: true,
    });
    expect(
      t.duringKey({ key: 'Tab', shiftKey: true }, () => t.controller.commitField({ row: 0, col: 1 }, qtyCol, '1', 'left', undefined)),
    ).toEqual({ type: 'field', cell: { row: 0, col: 0 }, select: true });
    expect(t.duringKey({ key: 'Tab' }, () => t.controller.commitField({ row: 0, col: 3 }, memoCol, '', 'right', undefined))).toEqual({
      type: 'strip',
      button: 'save',
    });
    expect(
      t.duringKey({ key: 'Tab', shiftKey: true }, () => t.controller.commitField({ row: 0, col: 0 }, nameCol, 'a', 'left', undefined)),
    ).toEqual({ type: 'strip', button: 'cancel' });
  });

  it('編集できない欄は飛ばす(canEditCell)', () => {
    const t = setup({ canEditCell: (_rowIndex, _colIndex, _row, column) => column.key !== 'qty' });
    t.open({ row: 0, col: 0 });
    expect(t.duringKey({ key: 'Tab' }, () => t.controller.commitField({ row: 0, col: 0 }, nameCol, 'a', 'right', undefined))).toEqual({
      type: 'field',
      cell: { row: 0, col: 2 },
      select: true,
    });
  });

  it('方向の無い確定(ほかを押した blur)はこの欄に留まる', () => {
    const t = setup();
    t.open({ row: 0, col: 0 });
    expect(t.controller.commitField({ row: 0, col: 0 }, nameCol, 'q', undefined, undefined)).toEqual({ type: 'stay' });
    expect(t.controller.isEditing()).toBe(true);
  });

  it('キーの無い向き(↓ / ↑)は保存、→ / ← は次 / 前の欄', () => {
    const t = setup();
    t.open({ row: 0, col: 0 });
    expect(t.controller.commitField({ row: 0, col: 0 }, nameCol, 'q', 'right', undefined)).toEqual({
      type: 'field',
      cell: { row: 0, col: 1 },
      select: true,
    });
    expect(t.controller.commitField({ row: 0, col: 1 }, qtyCol, '1', 'down', undefined)).toEqual({ type: 'saved' });
    expect(t.commitRows).toHaveBeenCalledTimes(1);
  });

  it('列の reject の検査に掛かる値は書かずに開いたまま', () => {
    const t = setup();
    const rejectCol: GridColumn<Row> = { ...qtyCol, validate: ({ value }) => (Number(value) > 100 ? '100 まで' : true), validationMode: 'reject' };
    t.open({ row: 0, col: 1 });
    expect(t.controller.commitField({ row: 0, col: 1 }, rejectCol, '500', 'right', undefined)).toEqual({
      type: 'rejected',
      message: '100 まで',
    });
    expect(t.controller.getSnapshot()?.changed).toBe(false);
  });
});

describe('検査を通らないときの保存', () => {
  it('エラーがこの欄なら開いたまま(rejected)、帯にメッセージ、エラーの欄の印', () => {
    const t = setup();
    t.open({ row: 0, col: 0 });
    const outcome = t.duringKey({ key: 'Enter' }, () => t.controller.commitField({ row: 0, col: 0 }, nameCol, '', 'down', undefined));
    expect(outcome).toEqual({ type: 'rejected', message: '名前は必須です' });
    expect(t.commitRows).not.toHaveBeenCalled();
    const snap = t.controller.getSnapshot();
    expect(snap?.messages).toEqual([{ text: '名前は必須です', columnKey: 'name', columnTitle: '名前' }]);
    expect(Array.from(snap?.errorKeys.keys() ?? [])).toEqual(['name']);
  });

  it('エラーがほかの欄ならその欄を開く(field)', () => {
    const t = setup();
    t.open({ row: 0, col: 0 });
    t.controller.commitField({ row: 0, col: 0 }, nameCol, '', 'right', undefined);
    const outcome = t.duringKey({ key: 'Enter' }, () => t.controller.commitField({ row: 0, col: 1 }, qtyCol, '5', 'down', undefined));
    expect(outcome).toEqual({ type: 'field', cell: { row: 0, col: 0 } });
  });

  it('保存できなかった後は直すたびに見直し、通れば保存できる', () => {
    const t = setup();
    t.open({ row: 0, col: 1 });
    t.duringKey({ key: 'Enter' }, () => t.controller.commitField({ row: 0, col: 1 }, qtyCol, '-1', 'down', undefined));
    expect(t.controller.getSnapshot()?.messages).toHaveLength(1);
    t.controller.commitField({ row: 0, col: 1 }, qtyCol, '4', undefined, undefined);
    expect(t.controller.getSnapshot()?.messages).toEqual([]);
    expect(t.controller.stopRowEdit()).toBe(true);
    expect(t.commitRows).toHaveBeenCalledTimes(1);
  });

  it('行の全体のエラーは帯の最初のメッセージ(列のキーは null)。この欄のエラーにはせずエディタを開いたまま(RH5-02)', () => {
    const t = setup({ validateRow: (row) => (row.qty > 5 && row.memo === '' ? '5 を超えるならメモが要ります' : undefined) });
    t.open({ row: 0, col: 1 });
    const outcome = t.duringKey({ key: 'Enter' }, () => t.controller.commitField({ row: 0, col: 1 }, qtyCol, '9', 'down', undefined));
    expect(outcome).toEqual({ type: 'keep' });
    expect(t.model().getRow(0)).toMatchObject({ qty: 9 });
    expect(t.controller.getSnapshot()?.messages).toEqual([{ text: '5 を超えるならメモが要ります', columnKey: null, columnTitle: null }]);
  });

  it('stopRowEdit() は保存できなければ false で最初のエラーの欄を開く', () => {
    const t = setup();
    t.open({ row: 0, col: 1 });
    t.controller.commitField({ row: 0, col: 1 }, qtyCol, '-3', undefined, undefined);
    t.startEdit.mockClear();
    t.store.dispatch(gridActions.stopEdit());
    expect(t.controller.stopRowEdit()).toBe(false);
    expect(t.startEdit).toHaveBeenCalledWith({ row: 0, col: 1 });
  });
});

describe('行のキーで届いた確定', () => {
  it('編集中の行なら下書きへ、ほかの行なら null', () => {
    const t = setup();
    t.open({ row: 1, col: 0 });
    expect(t.controller.commitKeyed(2, memoCol, '後から', undefined, false)).toEqual({ status: 'committed' });
    expect(t.model().getRow(1)).toMatchObject({ memo: '後から' });
    expect(t.controller.commitKeyed(1, memoCol, 'x', undefined, false)).toBeNull();
    expect(t.commitRows).not.toHaveBeenCalled();
  });
});

describe('取消', () => {
  it('Escape のキーの取消は行の編集を取り消す(rows は変えない)', async () => {
    const t = setup();
    t.open({ row: 0, col: 0 });
    t.controller.commitField({ row: 0, col: 0 }, nameCol, 'z', undefined, undefined);
    expect(t.duringKey({ key: 'Escape' }, () => t.controller.cancelField(0))).toBe('row');
    expect(t.controller.isEditing()).toBe(false);
    expect(t.commitRows).not.toHaveBeenCalled();
    await flushMicrotasks();
    expect(t.onRowEditStop).toHaveBeenCalledWith(expect.objectContaining({ reason: 'cancel', changed: true }));
  });

  it('キーの無い取消(select の blur など)はその欄を閉じるだけ', () => {
    const t = setup();
    t.open({ row: 0, col: 0 });
    expect(t.controller.cancelField(0)).toBe('field');
    expect(t.controller.isEditing()).toBe(true);
    expect(t.controller.cancelField(2)).toBeNull();
  });

  it('stopRowEdit({ cancel: true }) は開いているエディタも閉じて取り消す', () => {
    const t = setup();
    t.open({ row: 0, col: 0 });
    expect(t.controller.stopRowEdit({ cancel: true })).toBe(true);
    expect(t.cancelEditor).toHaveBeenCalled();
    expect(t.controller.isEditing()).toBe(false);
    expect(t.controller.stopRowEdit()).toBe(false);
  });

  it('帯の「取消」と「保存」', () => {
    const t = setup();
    t.open({ row: 0, col: 0 });
    t.controller.commitField({ row: 0, col: 0 }, nameCol, 'z', undefined, undefined);
    t.store.dispatch(gridActions.stopEdit());
    t.controller.pressButton('save');
    expect(t.commitRows).toHaveBeenCalledTimes(1);
    t.open({ row: 1, col: 0 });
    t.controller.pressButton('cancel');
    expect(t.controller.isEditing()).toBe(false);
    expect(t.commitRows).toHaveBeenCalledTimes(1);
  });

  it('元に戻すの前は行の編集を取り消して false(行の編集が無ければ true)', () => {
    const t = setup();
    expect(t.controller.beforeRestore()).toBe(true);
    t.open({ row: 0, col: 0 });
    expect(t.controller.beforeRestore()).toBe(false);
    expect(t.controller.isEditing()).toBe(false);
    expect(t.cancelEditor).toHaveBeenCalled();
  });
});

describe('serverSide の保存', () => {
  it('直した欄だけを 1 回の書き戻しで(行の番号は今の並び)', () => {
    const apply = vi.fn<(edits: ServerSideCellEditInput<Row>[]) => number>((edits) => edits.length);
    const t = setup({ applyServerSideCellEdits: apply, commitRows: undefined });
    t.open({ row: 2, col: 0 });
    t.controller.commitField({ row: 2, col: 0 }, nameCol, 'zz', 'right', undefined);
    t.duringKey({ key: 'Enter' }, () => t.controller.commitField({ row: 2, col: 1 }, qtyCol, '7', 'down', undefined));
    expect(apply).toHaveBeenCalledTimes(1);
    expect(apply.mock.calls[0]?.[0].map((edit) => [edit.viewIndex, edit.column.key, edit.value])).toEqual([
      [2, 'name', 'zz'],
      [2, 'qty', 7],
    ]);
    expect(t.controller.isEditing()).toBe(false);
  });

  it('書き戻しが受け付けなかったら編集のまま', () => {
    const apply = vi.fn(() => 0);
    const t = setup({ applyServerSideCellEdits: apply, commitRows: undefined });
    t.open({ row: 0, col: 0 });
    t.controller.commitField({ row: 0, col: 0 }, nameCol, 'zz', undefined, undefined);
    t.store.dispatch(gridActions.stopEdit());
    expect(t.controller.stopRowEdit()).toBe(false);
    expect(t.controller.isEditing()).toBe(true);
  });
});

describe('まとめて書く操作の包み', () => {
  it('wrapRows は編集中の行を下書きにした rows(直しが無ければ渡した rows)', () => {
    const t = setup();
    t.open({ row: 1, col: 0 });
    expect(t.controller.wrapRows(t.rows())).toBe(t.rows());
    t.controller.commitField({ row: 1, col: 0 }, nameCol, 'B2', undefined, undefined);
    const wrapped = t.controller.wrapRows(t.rows());
    expect(wrapped[1]).toMatchObject({ name: 'B2' });
    expect(wrapped[0]).toBe(t.rows()[0]);
    expect(t.controller.wrapRows(t.rows())).toBe(wrapped);
  });

  it('編集中の行への書き込みは下書きへ回し、ほかの行は検査して書く', () => {
    const t = setup();
    const change = vi.fn<(next: Row[]) => void>();
    t.open({ row: 1, col: 0 });
    const seen = t.controller.wrapRows(t.rows());
    const next = seen.slice();
    next[0] = { ...(next[0] as Row), memo: 'm0' };
    next[1] = { ...(next[1] as Row), memo: 'm1' };
    next[2] = { ...(next[2] as Row), qty: -1 };
    t.controller.wrapRowsChange(change)(next);
    expect(change).toHaveBeenCalledTimes(1);
    const out = change.mock.calls[0]?.[0] as Row[];
    expect(out[0]).toMatchObject({ memo: 'm0' });
    // 編集中の行は元の行のまま(下書きへ)。
    expect(out[1]).toBe(t.rows()[1]);
    // 検査を通らない行は書かない。
    expect(out[2]).toBe(t.rows()[2]);
    expect(t.model().getRow(1)).toMatchObject({ memo: 'm1' });
  });

  it('編集中の行だけへの書き込みは change を呼ばない', () => {
    const t = setup();
    const change = vi.fn();
    t.open({ row: 1, col: 0 });
    const next = t.rows().slice();
    next[1] = { ...(next[1] as Row), memo: 'x' };
    t.controller.wrapRowsChange(change)(next);
    expect(change).not.toHaveBeenCalled();
    expect(t.model().getRow(1)).toMatchObject({ memo: 'x' });
  });

  it('セル単位(editMode が cell)でも validateRow で絞る', () => {
    const t = setup({ enabled: false });
    const change = vi.fn<(next: Row[]) => void>();
    const next = t.rows().slice();
    next[0] = { ...(next[0] as Row), name: '' };
    next[1] = { ...(next[1] as Row), name: 'ok' };
    t.controller.wrapRowsChange(change)(next);
    const out = change.mock.calls[0]?.[0] as Row[];
    expect(out[0]).toBe(t.rows()[0]);
    expect(out[1]).toMatchObject({ name: 'ok' });
    expect(t.controller.checkRowWrite(t.rows()[0] as Row, { ...(t.rows()[0] as Row), qty: -1 })).toBe('0 以上にしてください');
  });

  // 変更(1.20.0 の実アプリでの点検 RH4-03): 下書きへ回した分の決着は、行を保存して書き戻したときに知らせる(取り消したら false)。
  it('serverSide: 編集中の行の変更は下書きへ回し、決着を待つ呼び出しには行を保存した書き戻しの決着で知らせる', async () => {
    const settles: ((saved: boolean) => void)[] = [];
    const apply = vi.fn<(edits: ServerSideCellEditInput<Row>[], onSettled?: (saved: boolean) => void) => number>((edits, onSettled) => {
      if (onSettled !== undefined) {
        settles.push(onSettled);
      }
      return edits.length;
    });
    const t = setup({ applyServerSideCellEdits: apply, commitRows: undefined });
    t.open({ row: 0, col: 0 });
    const wrapped = t.controller.wrapServerSideEdits(apply);
    const settled = vi.fn();
    expect(wrapped([{ viewIndex: 0, column: memoCol, value: 'm' }], settled)).toBe(1);
    expect(apply).not.toHaveBeenCalled();
    await flushMicrotasks();
    // まだ行を保存していない(行の検査の前)。
    expect(settled).not.toHaveBeenCalled();
    expect(t.model().getRow(0)).toMatchObject({ memo: 'm' });
    t.store.dispatch(gridActions.stopEdit());
    expect(t.controller.stopRowEdit()).toBe(true);
    expect(apply).toHaveBeenCalledTimes(1);
    expect(apply.mock.calls[0]?.[0].map((edit) => [edit.viewIndex, edit.column.key, edit.value])).toEqual([[0, 'memo', 'm']]);
    expect(settled).not.toHaveBeenCalled();
    settles[0]?.(true);
    expect(settled).toHaveBeenCalledWith(true);

    // 取り消したら false。
    t.open({ row: 1, col: 0 });
    const cancelled = vi.fn();
    wrapped([{ viewIndex: 1, column: memoCol, value: 'x' }], cancelled);
    expect(t.controller.stopRowEdit({ cancel: true })).toBe(true);
    await flushMicrotasks();
    expect(cancelled).toHaveBeenCalledWith(false);

    // ほかの行は検査して書き戻す(編集中の行が無いとき)。
    expect(
      wrapped([
        { viewIndex: 1, column: memoCol, value: 'n' },
        { viewIndex: 2, column: nameCol, value: '' },
      ]),
    ).toBe(1);
    expect(apply.mock.calls[1]?.[0].map((edit) => edit.viewIndex)).toEqual([1]);
  });

  it('serverSide: 編集中の行とほかの行へ同時に書いたら、両方の決着がそろってから知らせる(ほかの行を書かなければ行の保存だけ)', async () => {
    const settles: ((saved: boolean) => void)[] = [];
    const apply = vi.fn<(edits: ServerSideCellEditInput<Row>[], onSettled?: (saved: boolean) => void) => number>((edits, onSettled) => {
      if (onSettled !== undefined) {
        settles.push(onSettled);
      }
      return edits.length;
    });
    const t = setup({ applyServerSideCellEdits: apply, commitRows: undefined });
    t.open({ row: 0, col: 0 });
    const wrapped = t.controller.wrapServerSideEdits(apply);
    const settled = vi.fn();
    expect(
      wrapped(
        [
          { viewIndex: 0, column: memoCol, value: 'm' },
          { viewIndex: 1, column: memoCol, value: 'n' },
        ],
        settled,
      ),
    ).toBe(2);
    // ほかの行はすぐ書き戻す。
    expect(apply.mock.calls[0]?.[0].map((edit) => edit.viewIndex)).toEqual([1]);
    settles[0]?.(true);
    expect(settled).not.toHaveBeenCalled();
    t.store.dispatch(gridActions.stopEdit());
    expect(t.controller.stopRowEdit()).toBe(true);
    settles[1]?.(true);
    expect(settled).toHaveBeenCalledWith(true);

    // 書き戻しが失敗したら false。
    const failed = vi.fn();
    t.open({ row: 2, col: 0 });
    wrapped(
      [
        { viewIndex: 2, column: memoCol, value: 'q' },
        { viewIndex: 0, column: memoCol, value: 'r' },
      ],
      failed,
    );
    settles[2]?.(false);
    t.store.dispatch(gridActions.stopEdit());
    expect(t.controller.stopRowEdit()).toBe(true);
    settles[3]?.(true);
    expect(failed).toHaveBeenCalledWith(false);
  });

  it('serverSide: 取り直しの間(saveLocked)の保存は待ち、終わったら保存する(RH4-01)', () => {
    const apply = vi.fn<(edits: ServerSideCellEditInput<Row>[]) => number>((edits) => edits.length);
    const t = setup({ applyServerSideCellEdits: apply, commitRows: undefined });
    t.open({ row: 0, col: 0 });
    t.setExtra({ saveLocked: true });
    expect(t.duringKey({ key: 'Enter' }, () => t.controller.commitField({ row: 0, col: 0 }, nameCol, 'zz', 'down', undefined))).toEqual({
      type: 'stay',
    });
    // 'stay' はエディタを閉じる(editController)。
    t.store.dispatch(gridActions.stopEdit());
    t.update();
    expect(apply).not.toHaveBeenCalled();
    expect(t.controller.isEditing()).toBe(true);
    t.setExtra({ saveLocked: false });
    expect(apply).toHaveBeenCalledTimes(1);
    expect(apply.mock.calls[0]?.[0].map((edit) => [edit.viewIndex, edit.column.key, edit.value])).toEqual([[0, 'name', 'zz']]);
    expect(t.controller.isEditing()).toBe(false);
  });

  it('案内の文(既定と関数)', () => {
    expect(formatRowValidationSkipped(undefined, 2, '必須')).toBe('2 行は検査を通らないため書きませんでした(必須)');
    expect(formatRowValidationSkipped('{count} rows skipped: {message}', 2, 'x')).toBe('2 rows skipped: x');
    expect(formatRowValidationSkipped(({ count }) => `n=${count}`, 3, 'x')).toBe('n=3');
  });
});

describe('並び・ほかの行・表の外', () => {
  it('並びが変わったら行のキーで付いていく', () => {
    const t = setup();
    t.open({ row: 0, col: 0 });
    t.controller.commitField({ row: 0, col: 0 }, nameCol, 'z', undefined, undefined);
    t.setRows(t.rows(), [2, 1, 0]);
    expect(t.controller.getSnapshot()?.viewRow).toBe(2);
    expect(t.model().getRow(2)).toMatchObject({ id: 1, name: 'z' });
    expect(t.model().getRow(0)).toMatchObject({ id: 3, name: 'c' });
  });

  it('ほかの行の編集が始まったら保存してから始める', () => {
    const t = setup();
    t.open({ row: 0, col: 0 });
    t.controller.commitField({ row: 0, col: 0 }, nameCol, 'z', undefined, undefined);
    t.store.dispatch(gridActions.stopEdit());
    t.open({ row: 2, col: 0 });
    expect(t.commitRows).toHaveBeenCalledTimes(1);
    expect(t.controller.getSnapshot()?.rowKey).toBe(3);
  });

  it('保存できないままほかの行の編集が始まったら、その編集をやめてエラーの欄へ', async () => {
    const t = setup();
    t.open({ row: 0, col: 0 });
    t.controller.commitField({ row: 0, col: 0 }, nameCol, '', undefined, undefined);
    t.store.dispatch(gridActions.stopEdit());
    t.startEdit.mockClear();
    t.open({ row: 2, col: 0 });
    expect(t.cancelEditor).toHaveBeenCalled();
    expect(t.controller.getSnapshot()?.rowKey).toBe(1);
    await flushMicrotasks();
    expect(t.startEdit).toHaveBeenLastCalledWith({ row: 0, col: 0 });
  });

  it('アクティブセルが行の外へ移ったら保存(エディタが閉じている間)', () => {
    const t = setup();
    t.open({ row: 0, col: 0 });
    t.controller.commitField({ row: 0, col: 0 }, nameCol, 'z', undefined, undefined);
    t.store.dispatch(gridActions.stopEdit());
    t.update();
    t.activate({ row: 2, col: 0 });
    t.update();
    expect(t.commitRows).toHaveBeenCalledTimes(1);
    expect(t.controller.isEditing()).toBe(false);
  });

  it('表から外れた行は通れば保存、通らなければ取り消し', () => {
    const t = setup();
    t.open({ row: 0, col: 0 });
    t.controller.commitField({ row: 0, col: 0 }, nameCol, 'z', undefined, undefined);
    t.store.dispatch(gridActions.stopEdit());
    t.setRows(t.rows(), [1, 2]);
    expect(t.commitRows).toHaveBeenCalledTimes(1);
    expect(t.controller.isEditing()).toBe(false);
  });

  it('行の編集が効かなくなったら保存する', () => {
    const t = setup();
    t.open({ row: 0, col: 0 });
    t.controller.commitField({ row: 0, col: 0 }, nameCol, 'z', undefined, undefined);
    t.setExtra({ enabled: false });
    expect(t.commitRows).toHaveBeenCalledTimes(1);
    expect(t.controller.isEditing()).toBe(false);
  });

  it('表の外を押したら打ちかけを確定し、その click の処理の後に保存(通らなければ編集のまま)', () => {
    const t = setup();
    t.open({ row: 0, col: 0 });
    t.controller.commitField({ row: 0, col: 0 }, nameCol, 'z', undefined, undefined);
    t.outside.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
    expect(t.flushEditor).toHaveBeenCalled();
    // 押した時点では保存しない(押した所の click のハンドラを先に)。
    expect(t.commitRows).not.toHaveBeenCalled();
    t.outside.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(t.commitRows).toHaveBeenCalledTimes(1);

    t.open({ row: 1, col: 0 });
    t.controller.commitField({ row: 1, col: 0 }, nameCol, '', undefined, undefined);
    t.outside.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
    t.outside.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(t.commitRows).toHaveBeenCalledTimes(1);
    expect(t.controller.isEditing()).toBe(true);
  });

  it('表の外のボタンの click で stopRowEdit({ cancel: true }) を呼ぶと保存せずに取り消す(QB-1)', async () => {
    const t = setup();
    t.open({ row: 0, col: 0 });
    t.controller.commitField({ row: 0, col: 0 }, nameCol, 'z', undefined, undefined);
    let result: boolean | undefined;
    t.outside.addEventListener('click', () => {
      result = t.controller.stopRowEdit({ cancel: true });
    });
    t.outside.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
    t.outside.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(result).toBe(true);
    expect(t.commitRows).not.toHaveBeenCalled();
    expect(t.controller.isEditing()).toBe(false);
    await flushMicrotasks();
    expect(t.onRowEditStop).toHaveBeenCalledWith(expect.objectContaining({ reason: 'cancel', changed: true }));
  });

  it('表の外で押して click が来なければ、離した後に保存する(ドラッグ・click を止める部品)', () => {
    vi.useFakeTimers();
    try {
      const t = setup();
      t.open({ row: 0, col: 0 });
      t.controller.commitField({ row: 0, col: 0 }, nameCol, 'z', undefined, undefined);
      t.outside.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'mouse' }));
      t.outside.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerType: 'mouse' }));
      expect(t.commitRows).not.toHaveBeenCalled();
      vi.runAllTimers();
      expect(t.commitRows).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('保存できないままほかの行を押したら押した操作を止めて、エラーの欄を開く', async () => {
    const t = setup();
    const rowEl = document.createElement('div');
    rowEl.className = 'ssg-body-row';
    rowEl.setAttribute('data-row-index', '2');
    const cellEl = document.createElement('div');
    cellEl.className = 'ssg-body-cell';
    cellEl.setAttribute('data-ssg-col-key', 'name');
    rowEl.appendChild(cellEl);
    t.root.appendChild(rowEl);
    t.open({ row: 0, col: 1 });
    t.controller.commitField({ row: 0, col: 1 }, qtyCol, '-1', undefined, undefined);
    t.startEdit.mockClear();
    const down = new PointerEvent('pointerdown', { bubbles: true, cancelable: true });
    cellEl.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    // 修正(1.20.0 の実ブラウザの確かめ R6-2): 打ちかけを確定して閉じた直後は、閉じたことが描かれてから(マイクロタスクの後で)開く。
    await Promise.resolve();
    await Promise.resolve();
    expect(t.startEdit).toHaveBeenCalledWith({ row: 0, col: 1 });
    const mouse = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    cellEl.dispatchEvent(mouse);
    expect(mouse.defaultPrevented).toBe(true);
  });

  it('編集中の行の別の欄を押したらその欄を開く(範囲の選択は始めない)', () => {
    const t = setup();
    const rowEl = document.createElement('div');
    rowEl.className = 'ssg-body-row';
    rowEl.setAttribute('data-row-index', '0');
    const cellEl = document.createElement('div');
    cellEl.className = 'ssg-body-cell';
    cellEl.setAttribute('data-ssg-col-key', 'memo');
    rowEl.appendChild(cellEl);
    t.root.appendChild(rowEl);
    t.open({ row: 0, col: 0 });
    t.startEdit.mockClear();
    const down = new PointerEvent('pointerdown', { bubbles: true, cancelable: true });
    cellEl.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    expect(t.flushEditor).toHaveBeenCalled();
    expect(t.startEdit).toHaveBeenCalledWith({ row: 0, col: 3 });
  });
});

describe('エディタの閉じた欄のキー(ルート)', () => {
  it('Tab は次の欄を開き、最後の欄では帯の「保存」へ', () => {
    const t = setup();
    const strip = document.createElement('div');
    strip.setAttribute('data-ssg-row-edit-strip', '');
    const save = document.createElement('button');
    save.setAttribute(ROW_EDIT_BUTTON_ATTRIBUTE, 'save');
    const cancel = document.createElement('button');
    cancel.setAttribute(ROW_EDIT_BUTTON_ATTRIBUTE, 'cancel');
    strip.append(save, cancel);
    t.root.appendChild(strip);
    t.open({ row: 0, col: 0 });
    t.store.dispatch(gridActions.stopEdit());
    t.startEdit.mockClear();
    t.root.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    expect(t.startEdit).toHaveBeenCalledWith({ row: 0, col: 1 });
    t.store.dispatch(gridActions.stopEdit());
    t.activate({ row: 0, col: 3 });
    t.root.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(save);
    // 帯の中の Tab: 保存 → 取消 → 最初の欄。
    save.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(cancel);
    t.startEdit.mockClear();
    cancel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    expect(t.startEdit).toHaveBeenCalledWith({ row: 0, col: 0 });
  });

  it('Enter は保存して editorEnterMove の向きへ動く', () => {
    const t = setup({ editorEnterMove: 'down' });
    t.open({ row: 0, col: 0 });
    t.controller.commitField({ row: 0, col: 0 }, nameCol, 'z', undefined, undefined);
    t.store.dispatch(gridActions.stopEdit());
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    t.root.dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(true);
    expect(t.commitRows).toHaveBeenCalledTimes(1);
    expect(t.store.getState().activeCell).toEqual({ row: 1, col: 0 });
  });

  it('Escape は取り消す', () => {
    const t = setup();
    t.open({ row: 0, col: 0 });
    t.store.dispatch(gridActions.stopEdit());
    t.root.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(t.controller.isEditing()).toBe(false);
  });

  it('↓ で行を出るときに保存できなければ止めてエラーの欄へ', () => {
    const t = setup();
    t.open({ row: 0, col: 0 });
    t.controller.commitField({ row: 0, col: 0 }, nameCol, '', undefined, undefined);
    t.store.dispatch(gridActions.stopEdit());
    t.startEdit.mockClear();
    const down = new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true });
    t.root.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    expect(t.startEdit).toHaveBeenCalledWith({ row: 0, col: 0 });
  });
});

describe('1.20.0 の見直しの直し', () => {
  // rowKeyGetter の無い表(行のキー = rows の番号)の行モデル。
  const indexKeyModel = (rows: Row[]): RowModel<Row> => ({
    getRow: (i) => rows[i] as Row,
    getRowCount: () => rows.length,
    getSourceIndex: (i) => i,
    getRowKey: (i) => i,
  });

  it('QA-1: rowKeyGetter の無い表で上に行を足しても、下書きは同じ行に保存する', () => {
    let rows = makeRows();
    const t = setup({ rowKeyGetter: undefined, rowModel: indexKeyModel(rows), rows });
    t.open({ row: 1, col: 0 });
    t.controller.commitField({ row: 1, col: 0 }, nameCol, 'z', undefined, undefined);
    t.store.dispatch(gridActions.stopEdit());
    rows = [{ id: 0, name: 'new', qty: 0, code: 'X0', memo: '' }, ...rows];
    // 編集中の行(id 2)は 2 番目へずれた。アクティブセルは番号のまま(1 = 別の行)なので、行を出たとして保存する。
    expect(t.controller.wrapRowModel(indexKeyModel(rows), true).getRow(1)).toBe(rows[1]);
    t.setExtra({ rows, rowModel: indexKeyModel(rows) });
    expect(t.commitRows).toHaveBeenCalledTimes(1);
    const saved = t.commitRows.mock.calls[0]?.[0];
    expect(saved?.[1]).toBe(rows[1]);
    expect(saved?.[2]).toMatchObject({ id: 2, name: 'z' });
  });

  it('QA-1: rowKeyGetter の無い表で編集中の行が消えたら、ほかの行へ書かずに取り消して知らせる', async () => {
    let rows = makeRows();
    const t = setup({ rowKeyGetter: undefined, rowModel: indexKeyModel(rows), rows });
    t.open({ row: 1, col: 0 });
    t.controller.commitField({ row: 1, col: 0 }, nameCol, 'z', undefined, undefined);
    t.store.dispatch(gridActions.stopEdit());
    const removed = rows[1];
    rows = rows.filter((row) => row !== removed);
    t.setExtra({ rows, rowModel: indexKeyModel(rows) });
    expect(t.controller.isEditing()).toBe(false);
    expect(t.commitRows).not.toHaveBeenCalled();
    await flushMicrotasks();
    expect(t.onRowEditStop.mock.calls).toEqual([[{ row: removed, rowKey: -1, rowIndex: 1, reason: 'cancel', changed: true }]]);
  });

  it('QA-3: 編集中の行を外から消したら onRowEditStop を呼び、stopRowEdit は false', async () => {
    const t = setup();
    t.open({ row: 1, col: 0 });
    t.controller.commitField({ row: 1, col: 0 }, nameCol, 'z', undefined, undefined);
    t.store.dispatch(gridActions.stopEdit());
    const removed = t.rows()[1];
    // 行モデルは前のまま(update の前)に rows だけ消えた: stopRowEdit は書けないので false。
    const rows = t.rows().filter((row) => row !== removed);
    t.setExtra({ rows: rows, rowModel: baseModel(t.rows()) });
    expect(t.controller.stopRowEdit()).toBe(false);
    expect(t.controller.isEditing()).toBe(false);
    await flushMicrotasks();
    expect(t.onRowEditStop).toHaveBeenCalledWith(expect.objectContaining({ row: removed, rowKey: 2, reason: 'cancel', changed: true }));
  });

  it('QA-4: serverSide で同じ番号に別の行が来たら、別の行で知らせずに取り消す', async () => {
    const apply = vi.fn<(edits: ServerSideCellEditInput<Row>[]) => number>((edits) => edits.length);
    const t = setup({ applyServerSideCellEdits: apply, commitRows: undefined });
    t.open({ row: 1, col: 0 });
    t.controller.commitField({ row: 1, col: 0 }, nameCol, 'z', undefined, undefined);
    t.store.dispatch(gridActions.stopEdit());
    const original = t.rows()[1];
    t.setRows(t.rows(), [0, 2]);
    expect(t.controller.isEditing()).toBe(false);
    expect(apply).not.toHaveBeenCalled();
    await flushMicrotasks();
    expect(t.onRowEditStop).toHaveBeenCalledWith(expect.objectContaining({ row: original, rowKey: 2, reason: 'cancel', changed: true }));
  });

  it('QA-9: 並びが変わった描画で、update の前でも同じ番号の別の行に下書きを重ねない', () => {
    const t = setup();
    t.open({ row: 0, col: 0 });
    t.controller.commitField({ row: 0, col: 0 }, nameCol, 'z', undefined, undefined);
    const model = t.controller.wrapRowModel(baseModel(t.rows(), [2, 1, 0]), true);
    expect(model.getRow(0)).toBe(t.rows()[2]);
    expect(model.getRow(2)).toMatchObject({ id: 1, name: 'a' });
  });

  it('QA-10: 閉じた後の確定は列を key で探す(列の定義を作り直した表)', () => {
    const t = setup();
    t.open({ row: 0, col: 0 });
    expect(t.controller.commitKeyed(1, { ...nameCol }, 'z', undefined, false)).toEqual({ status: 'committed' });
    expect(t.model().getRow(0)).toMatchObject({ name: 'z' });
  });

  it('QA-2: 表の中のほかの入力欄(検索バー)のキーは見ない', () => {
    const t = setup();
    const input = document.createElement('input');
    t.root.appendChild(input);
    t.open({ row: 0, col: 0 });
    t.controller.commitField({ row: 0, col: 0 }, nameCol, 'z', undefined, undefined);
    t.store.dispatch(gridActions.stopEdit());
    const received: string[] = [];
    input.addEventListener('keydown', (event) => received.push(event.key));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(received).toEqual(['Escape', 'Enter']);
    expect(t.controller.isEditing()).toBe(true);
    expect(t.commitRows).not.toHaveBeenCalled();
    // 入力受け(imeDirectInput)のキーは見る。
    const ime = document.createElement('textarea');
    ime.setAttribute('data-ssg-ime-input', '');
    t.root.appendChild(ime);
    ime.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(t.controller.isEditing()).toBe(false);
  });

  it('QA-12: 編集中の行の欄の右クリックは欄を開かない。保存できないままほかの行を右クリックしたらメニューも出さない', () => {
    const t = setup();
    const makeCell = (row: number) => {
      const rowEl = document.createElement('div');
      rowEl.className = 'ssg-body-row';
      rowEl.setAttribute('data-row-index', String(row));
      const cellEl = document.createElement('div');
      cellEl.className = 'ssg-body-cell';
      cellEl.setAttribute('data-ssg-col-key', 'qty');
      rowEl.appendChild(cellEl);
      t.root.appendChild(rowEl);
      return cellEl;
    };
    const own = makeCell(0);
    const other = makeCell(2);
    t.open({ row: 0, col: 0 });
    t.controller.commitField({ row: 0, col: 0 }, nameCol, '', undefined, undefined);
    t.store.dispatch(gridActions.stopEdit());
    t.startEdit.mockClear();
    const right = new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 2 });
    own.dispatchEvent(right);
    expect(right.defaultPrevented).toBe(false);
    expect(t.startEdit).not.toHaveBeenCalled();
    const rightOther = new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 2 });
    other.dispatchEvent(rightOther);
    expect(rightOther.defaultPrevented).toBe(true);
    const menu = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 });
    other.dispatchEvent(menu);
    expect(menu.defaultPrevented).toBe(true);
    expect(t.controller.isEditing()).toBe(true);
  });
});

describe('Excel の 1 行の貼り付け', () => {
  it('タブ区切りの 1 行は右の欄へ分けて下書きへ(編集できない欄は飛ばす)', () => {
    const t = setup();
    const editor = document.createElement('input');
    editor.className = 'ssg-cell-editor';
    t.root.appendChild(editor);
    t.open({ row: 0, col: 0 });
    const paste = new Event('paste', { bubbles: true, cancelable: true }) as ClipboardEvent;
    Object.defineProperty(paste, 'clipboardData', { value: { getData: () => 'ペン\t12\tX9\tメモ\n' } });
    editor.dispatchEvent(paste);
    expect(paste.defaultPrevented).toBe(true);
    expect(t.model().getRow(0)).toMatchObject({ name: 'ペン', qty: 12, code: 'X9', memo: 'メモ' });
    expect(t.commitRows).not.toHaveBeenCalled();
    expect(t.cancelEditor).toHaveBeenCalled();
  });

  it('タブの無い文字・複数行はふつうの貼り付け', () => {
    const t = setup();
    const editor = document.createElement('input');
    editor.className = 'ssg-cell-editor';
    t.root.appendChild(editor);
    t.open({ row: 0, col: 0 });
    for (const text of ['abc', 'a\tb\nc\td']) {
      const paste = new Event('paste', { bubbles: true, cancelable: true }) as ClipboardEvent;
      Object.defineProperty(paste, 'clipboardData', { value: { getData: () => text } });
      editor.dispatchEvent(paste);
      expect(paste.defaultPrevented).toBe(false);
    }
  });
});

describe('代役', () => {
  it('行の編集をせず、包みは渡したもののまま', () => {
    const inert = createInertRowEditController<Row>();
    const rows = makeRows();
    const change = vi.fn();
    const model = baseModel(rows);
    expect(inert.wrapRowModel(model, true)).toBe(model);
    expect(inert.wrapRows(rows)).toBe(rows);
    expect(inert.wrapRowsChange(change)).toBe(change);
    expect(inert.owns(0)).toBe(false);
    expect(inert.beforeRestore()).toBe(true);
    expect(inert.checkRowWrite(rows[0] as Row, rows[1] as Row)).toBeNull();
  });
});

describe('1.20.0 の実アプリでの点検の直し', () => {
  // 計算列(getValue だけ)を含む表。
  const totalCol: GridColumn<Row> = { key: 'total', title: '計', width: 80, getValue: (row) => row.qty * 10, editable: false };
  const codeView: GridColumn<Row> = { key: 'code', title: 'コード', width: 80, getValue: (row) => row.code.toLowerCase(), editable: false };
  // コードの列は表示だけの計算列(同じ key の本物の項目 code がある)。
  const withComputed = [...columns.filter((column) => column.key !== 'code'), totalCol, codeView];

  it('RH1-01: まとめて書くと計算列の値を保存する行へ書かない(同じ key の本物の項目も上書きしない)', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const t = setup({ columns: withComputed, visibleColumns: withComputed });
    const change = vi.fn<(next: Row[]) => void>();
    t.open({ row: 0, col: 0 });
    const seen = t.controller.wrapRows(t.rows());
    const next = seen.slice();
    next[0] = { ...(next[0] as Row), qty: 5 };
    t.controller.wrapRowsChange(change)(next);
    expect(change).not.toHaveBeenCalled();
    expect(t.model().getRow(0)).toMatchObject({ qty: 5, code: 'A' });
    expect(t.model().getRow(0)).not.toHaveProperty('total');
    t.duringKey({ key: 'Enter' }, () => t.controller.commitField({ row: 0, col: 0 }, nameCol, 'a2', 'down', undefined));
    await flushMicrotasks();
    const saved = t.commitRows.mock.calls.at(-1)?.[0] as Row[];
    expect(saved[0]).toEqual({ id: 1, name: 'a2', qty: 5, memo: '', code: 'A' });
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('RH1-01: 関数の形の書き込み(setCellValues)も計算列を写さず、key の項目そのものを書いたときだけ写す', () => {
    const t = setup({ columns: withComputed, visibleColumns: withComputed });
    t.open({ row: 1, col: 0 });
    const out = t.controller.wrapRowsUpdate((prev) => prev.map((row, i) => (i === 1 ? { ...row, qty: 7, code: 'Z' } : row)))(t.rows());
    expect(out).toBe(t.rows());
    expect(t.model().getRow(1)).toMatchObject({ qty: 7, code: 'Z' });
    expect(t.model().getRow(1)).not.toHaveProperty('total');
    // 元の値へ戻したら直しを消す。
    t.controller.wrapRowsUpdate((prev) => prev.map((row, i) => (i === 1 ? { ...row, code: 'B' } : row)))(t.rows());
    expect(t.model().getRow(1)).toMatchObject({ qty: 7, code: 'B' });
  });

  // 候補の一覧を開いたエディタ(aria-expanded)の入力欄でキーを配る。
  const editorWithList = (root: HTMLElement, expanded: boolean) => {
    const wrapper = document.createElement('div');
    wrapper.className = 'ssg-cell-editor';
    const input = document.createElement('input');
    input.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    wrapper.appendChild(input);
    root.appendChild(wrapper);
    return input;
  };
  const keyOn = <R,>(target: HTMLElement, init: KeyboardEventInit, fn: () => R): R => {
    let result: R | undefined;
    const listener = () => {
      result = fn();
    };
    target.addEventListener('keydown', listener);
    target.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }));
    target.removeEventListener('keydown', listener);
    return result as R;
  };

  it('RH4-06 / RH3-04: 候補の一覧を開いたエディタの Esc はその欄を閉じるだけ(行は取り消さない)、閉じた一覧なら取り消す', () => {
    const t = setup();
    t.open({ row: 0, col: 0 });
    t.controller.commitField({ row: 0, col: 0 }, nameCol, 'z', undefined, undefined);
    t.open({ row: 0, col: 1 });
    const open = editorWithList(t.root, true);
    expect(keyOn(open, { key: 'Escape' }, () => t.controller.cancelField(0))).toBe('field');
    expect(t.controller.isEditing()).toBe(true);
    expect(t.model().getRow(0)).toMatchObject({ name: 'z' });
    const closed = editorWithList(t.root, false);
    expect(keyOn(closed, { key: 'Escape' }, () => t.controller.cancelField(0))).toBe('row');
    expect(t.controller.isEditing()).toBe(false);
  });

  it('RH3-12: 候補の一覧を開いたエディタの Enter は候補を選ぶだけ(保存しない)', () => {
    const t = setup();
    t.open({ row: 0, col: 0 });
    const open = editorWithList(t.root, true);
    expect(keyOn(open, { key: 'Enter' }, () => t.controller.commitField({ row: 0, col: 0 }, nameCol, 'p', 'down', undefined))).toEqual({
      type: 'stay',
    });
    expect(t.commitRows).not.toHaveBeenCalled();
    expect(t.model().getRow(0)).toMatchObject({ name: 'p' });
    const closed = editorWithList(t.root, false);
    expect(keyOn(closed, { key: 'Enter' }, () => t.controller.commitField({ row: 0, col: 0 }, nameCol, 'p', 'down', undefined))).toEqual({
      type: 'saved',
    });
  });

  it('RH6-02: 行の全体のエラーで開くのは最後にいた欄(前は最初の欄)', () => {
    const t = setup({ validateRow: (row) => (row.name === 'x' ? '行のエラー' : undefined) });
    t.open({ row: 0, col: 0 });
    t.controller.commitField({ row: 0, col: 0 }, nameCol, 'x', undefined, undefined);
    t.store.dispatch(gridActions.stopEdit());
    t.open({ row: 0, col: 3 });
    t.store.dispatch(gridActions.stopEdit());
    t.update();
    t.startEdit.mockClear();
    t.root.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(t.commitRows).not.toHaveBeenCalled();
    expect(t.startEdit).toHaveBeenCalledWith({ row: 0, col: 3 });
  });

  it('RH4-02: 表の上下のバー(グリッドのルートの中・表の外)を押したら押した時点で保存し、通らなければ押した操作を止める', () => {
    const t = setup();
    const gridRoot = document.createElement('div');
    gridRoot.className = 'ssg-root';
    document.body.appendChild(gridRoot);
    gridRoot.appendChild(t.root);
    const pager = document.createElement('button');
    gridRoot.appendChild(pager);
    const pagerClick = vi.fn();
    pager.addEventListener('click', pagerClick);

    t.open({ row: 0, col: 0 });
    t.controller.commitField({ row: 0, col: 0 }, nameCol, 'z', undefined, undefined);
    const down = new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 });
    pager.dispatchEvent(down);
    // click を待たずに保存(ページを替える前に)。
    expect(t.commitRows).toHaveBeenCalledTimes(1);
    expect(down.defaultPrevented).toBe(false);
    pager.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(pagerClick).toHaveBeenCalledTimes(1);

    t.open({ row: 1, col: 0 });
    t.controller.commitField({ row: 1, col: 0 }, nameCol, '', undefined, undefined);
    t.store.dispatch(gridActions.stopEdit());
    t.update();
    const blocked = new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 });
    pager.dispatchEvent(blocked);
    expect(blocked.defaultPrevented).toBe(true);
    const mouseDown = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    pager.dispatchEvent(mouseDown);
    expect(mouseDown.defaultPrevented).toBe(true);
    pager.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    // 押した操作(ページ送り)は止め、エラーの欄を開く。
    expect(pagerClick).toHaveBeenCalledTimes(1);
    expect(t.commitRows).toHaveBeenCalledTimes(1);
    expect(t.controller.isEditing()).toBe(true);
    expect(t.startEdit).toHaveBeenLastCalledWith({ row: 1, col: 0 });

    // 右クリックは保存しない(メニューを開くだけ)。
    t.store.dispatch(gridActions.stopEdit());
    t.update();
    const right = new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 2 });
    pager.dispatchEvent(right);
    expect(right.defaultPrevented).toBe(false);
  });

  it('RH2-04 / RH3-06 / RH5-05: 帯の上の Ctrl+Z / ⌘+Y は行の編集を取り消し、表へフォーカスを戻す', () => {
    for (const init of [{ key: 'z', ctrlKey: true }, { key: 'y', metaKey: true }, { key: 'Z', ctrlKey: true, shiftKey: true }]) {
      const t = setup();
      const strip = document.createElement('div');
      strip.setAttribute('data-ssg-row-edit-strip', '');
      const save = document.createElement('button');
      save.setAttribute(ROW_EDIT_BUTTON_ATTRIBUTE, 'save');
      strip.append(save);
      t.root.appendChild(strip);
      t.open({ row: 0, col: 0 });
      t.controller.commitField({ row: 0, col: 0 }, nameCol, 'z', undefined, undefined);
      t.store.dispatch(gridActions.stopEdit());
      t.update();
      save.focus();
      const key = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
      save.dispatchEvent(key);
      expect(key.defaultPrevented).toBe(true);
      expect(t.controller.isEditing()).toBe(false);
      expect(t.commitRows).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(t.root);
      document.body.innerHTML = '';
    }
  });

  it('RH2-05 / RH6-03: validateRow が列に無いキーを返したら開発時に 1 回だけ警告し、行の全体のエラーとして保存しない', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const t = setup({ validateRow: (row: Row) => (row.name === 'x' ? { nmae: '名前が違います' } : null) });
      t.open({ row: 0, col: 0 });
      t.controller.commitField({ row: 0, col: 0 }, nameCol, 'x', undefined, undefined);
      t.store.dispatch(gridActions.stopEdit());
      t.update();
      expect(t.controller.stopRowEdit()).toBe(false);
      expect(t.controller.stopRowEdit()).toBe(false);
      expect(t.commitRows).not.toHaveBeenCalled();
      const calls = warn.mock.calls.filter((call) => String(call[0]).includes('nmae'));
      expect(calls).toHaveLength(1);
    } finally {
      warn.mockRestore();
    }
  });

  it('RH1-04: エディタを開いたまま帯の「取消」を押したら、エディタからフォーカスを動かさない(打ちかけを確定しない)', () => {
    const t = setup();
    const strip = document.createElement('div');
    strip.setAttribute('data-ssg-row-edit-strip', '');
    const cancel = document.createElement('button');
    cancel.setAttribute(ROW_EDIT_BUTTON_ATTRIBUTE, 'cancel');
    const save = document.createElement('button');
    save.setAttribute(ROW_EDIT_BUTTON_ATTRIBUTE, 'save');
    strip.append(save, cancel);
    t.root.appendChild(strip);
    t.open({ row: 0, col: 0 });
    cancel.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 }));
    const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    cancel.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    // 「保存」は今までどおり(フォーカスを動かして打ちかけを確定してから保存)。
    save.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 }));
    const saveDown = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    save.dispatchEvent(saveDown);
    expect(saveDown.defaultPrevented).toBe(false);
  });

  it('RH6-01: キーで次の欄を開いたら、フォーカスを取った入力欄の文字を全部選ぶ', () => {
    const t = setup();
    t.open({ row: 0, col: 0 });
    const wrapper = document.createElement('div');
    wrapper.className = 'ssg-cell-editor';
    const input = document.createElement('input');
    input.value = 'abc';
    wrapper.appendChild(input);
    t.startEdit.mockImplementation((cell) => {
      t.activate(cell);
      t.store.dispatch(gridActions.startEdit(cell));
      t.root.appendChild(wrapper);
      input.focus();
      input.setSelectionRange(3, 3);
      return true;
    });
    t.store.dispatch(gridActions.stopEdit());
    t.update();
    t.root.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    expect(t.startEdit).toHaveBeenCalledWith({ row: 0, col: 1 });
    expect(input.selectionStart).toBe(3);
    for (const cb of rafCallbacks.splice(0)) cb(0);
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe(3);
  });

});