// 追加(1.20.0 / 行単位の編集): editController が行の編集の行のエディタの確定と取消を行の編集の口(rowEdit)へ回すこと、
//   口の答えごとの後処理(開いたまま / 留まる / 次の欄を開く / 帯へ / 保存したらセル単位と同じ移動)と、セル単位の確定の
//   行の検査(checkRowWrite)を固定します。行の編集の中身は engine/rowEditController.test.ts。
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEditController, type EditController, type EditControllerArgs, type EditRowEditPort } from './editController';
import { createInitialGridUiState } from '../model/gridReducer';
import type { GridUiAction } from '../model/gridActions';
import type { GridColumn, RowModel } from '../model/gridTypes.unbound';

// 追加(2.0.0): シェルと同じく、描くときの合わせ直し(align)の後に update を呼びます。
const sync = <R extends object>(controller: EditController<R>, args: EditControllerArgs<R>) => {
  controller.align({ getUiState: () => args.uiState, dispatch: args.dispatch }, args);
  controller.update(args);
};

type Row = { id: number; qty: number; name: string };
const columns: GridColumn<Row>[] = [
  { key: 'qty', title: '数量', width: 80, editor: { type: 'number' } },
  { key: 'name', title: '名前', width: 80, editor: { type: 'text' } },
];
const makeRowModel = (rows: Row[]): RowModel<Row> => ({
  getRow: (i) => rows[i],
  getRowCount: () => rows.length,
  getSourceIndex: (i) => i,
  getRowKey: (i) => rows[i]?.id ?? i,
});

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
});

const flushRaf = () => {
  const callbacks = rafCallbacks;
  rafCallbacks = [];
  for (const cb of callbacks) cb(0);
};

const makePort = (outcome: ReturnType<EditRowEditPort<Row>['commitField']>) => {
  const port = {
    owns: vi.fn((row: number) => row === 0),
    commitField: vi.fn<EditRowEditPort<Row>['commitField']>(() => outcome),
    cancelField: vi.fn<EditRowEditPort<Row>['cancelField']>(() => 'field'),
    focusStrip: vi.fn<EditRowEditPort<Row>['focusStrip']>(() => false),
    openField: vi.fn<EditRowEditPort<Row>['openField']>(),
    commitKeyed: vi.fn<EditRowEditPort<Row>['commitKeyed']>(() => null),
  };
  return port;
};

const setup = (port: EditRowEditPort<Row> | undefined, extra: Partial<EditControllerArgs<Row>> = {}) => {
  const rows: Row[] = [
    { id: 1, qty: 1, name: 'a' },
    { id: 2, qty: 2, name: 'b' },
  ];
  const dispatch = vi.fn<(a: GridUiAction) => void>();
  const onRowsChange = vi.fn<(next: Row[]) => void>();
  const args: EditControllerArgs<Row> = {
    uiState: { ...createInitialGridUiState(), editingCell: { row: 0, col: 0 }, activeCell: { row: 0, col: 0 } },
    rows,
    visibleColumns: columns,
    rowModel: makeRowModel(rows),
    setEditorInitialValue: vi.fn(),
    onRowsChange,
    dispatch,
    gridRootRef: { current: null },
    editorActionGuardRef: { current: false },
    rowEdit: port,
    ...extra,
  };
  const c = createEditController<Row>();
  sync(c, args);
  const activated = () => dispatch.mock.calls.filter(([a]) => a.type === 'cell/activate').map(([a]) => (a as { cell: unknown }).cell);
  return { c, args, dispatch, onRowsChange, activated };
};

describe('editController の行の編集の口', () => {
  it('行の編集の行の確定は口へ回し、onRowsChange は呼ばない(下書きへ書くだけ)', () => {
    const port = makePort({ type: 'stay' });
    const t = setup(port);
    expect(t.c.commitEdit('5', undefined)).toEqual({ status: 'committed' });
    // 変更(2.0.1 / SS-6): 6 つ目は、保存して行を書く直前に呼ぶ関数(再入抑止とフォーカスの移動)。
    expect(port.commitField).toHaveBeenCalledWith({ row: 0, col: 0 }, columns[0], '5', undefined, undefined, expect.any(Function));
    expect(t.onRowsChange).not.toHaveBeenCalled();
    expect(t.dispatch.mock.calls.some(([a]) => a.type === 'edit/stop')).toBe(true);
  });

  it('口が持たない行(ほかの行)はセル単位のまま書く', () => {
    const port = makePort({ type: 'stay' });
    const t = setup(port, { uiState: { ...createInitialGridUiState(), editingCell: { row: 1, col: 0 } } });
    t.c.commitEdit('9', 'down');
    expect(port.commitField).not.toHaveBeenCalled();
    expect(t.onRowsChange).toHaveBeenCalledTimes(1);
  });

  it('rejected はエディタを開いたまま(閉じない)', () => {
    const port = makePort({ type: 'rejected', message: '必須です' });
    const t = setup(port);
    expect(t.c.commitEdit('', 'right')).toEqual({ status: 'rejected', message: '必須です' });
    expect(t.dispatch.mock.calls.some(([a]) => a.type === 'edit/stop')).toBe(false);
    expect(t.args.editorActionGuardRef.current).toBe(false);
  });

  it('field は次のフレームにその欄をアクティブにして口の openField を呼ぶ', () => {
    const port = makePort({ type: 'field', cell: { row: 0, col: 1 } });
    const t = setup(port);
    expect(t.c.commitEdit('5', 'right')).toEqual({ status: 'committed' });
    expect(port.openField).not.toHaveBeenCalled();
    flushRaf();
    expect(t.activated()).toContainEqual({ row: 0, col: 1 });
    expect(port.openField).toHaveBeenCalledWith({ row: 0, col: 1 }, false);
    expect(t.args.editorActionGuardRef.current).toBe(false);
  });

  it('keep(行の全体のエラー)はエディタを開いたまま・エラーにしない(RH5-02)', () => {
    const port = makePort({ type: 'keep' });
    const t = setup(port);
    expect(t.c.commitEdit('5', 'down')).toEqual({ status: 'committed' });
    expect(t.dispatch.mock.calls.some(([a]) => a.type === 'edit/stop')).toBe(false);
    flushRaf();
    expect(t.activated()).toEqual([]);
  });

  it('field の select はキーで移った欄の文字を選ぶ印として openField へ渡す(RH6-01)', () => {
    const port = makePort({ type: 'field', cell: { row: 0, col: 1 }, select: true });
    const t = setup(port);
    t.c.commitEdit('5', 'right');
    flushRaf();
    expect(port.openField).toHaveBeenCalledWith({ row: 0, col: 1 }, true);
  });

  it('strip は帯のボタンへフォーカスを移し、移せたらセルへ戻さない', () => {
    const port = makePort({ type: 'strip', button: 'save' });
    port.focusStrip.mockReturnValue(true);
    const t = setup(port);
    t.c.commitEdit('5', 'right');
    expect(port.focusStrip).toHaveBeenCalledWith('save');
    flushRaf();
    expect(t.activated()).toEqual([]);
    expect(port.openField).not.toHaveBeenCalled();
  });

  it('saved はセル単位の確定と同じ後処理(向きの先へ)で、書き込みはしない', () => {
    const port = makePort({ type: 'saved' });
    const t = setup(port);
    expect(t.c.commitEdit('5', 'down')).toEqual({ status: 'committed' });
    expect(t.onRowsChange).not.toHaveBeenCalled();
    flushRaf();
    expect(t.activated()).toContainEqual({ row: 1, col: 0 });
  });

  it('取消は口の cancelField へ編集していた行を渡す', () => {
    const port = makePort({ type: 'stay' });
    const t = setup(port);
    t.c.cancelEdit();
    expect(port.cancelField).toHaveBeenCalledWith(0);
  });

  it('flushDraft は預かった打ちかけの確定を呼ぶ(無ければ false)', () => {
    const t = setup(undefined);
    expect(t.c.flushDraft()).toBe(false);
    const flush = vi.fn();
    t.c.registerDraftFlush(flush);
    expect(t.c.flushDraft()).toBe(true);
    expect(flush).toHaveBeenCalledTimes(1);
    t.args.editorActionGuardRef.current = true;
    expect(t.c.flushDraft()).toBe(false);
  });
});

describe('editController のセル単位の確定の行の検査(checkRowWrite)', () => {
  it('新しくエラーが出るなら書かずにエディタを開いたまま', () => {
    const checkRowWrite = vi.fn((_before: Row, after: Row) => (after.qty > 10 ? '10 までです' : null));
    const t = setup(undefined, { checkRowWrite });
    expect(t.c.commitEdit('50', 'down')).toEqual({ status: 'rejected', message: '10 までです' });
    expect(t.onRowsChange).not.toHaveBeenCalled();
    expect(checkRowWrite).toHaveBeenCalledWith({ id: 1, qty: 1, name: 'a' }, { id: 1, qty: 50, name: 'a' });
  });

  it('通れば書く', () => {
    const checkRowWrite = vi.fn(() => null);
    const t = setup(undefined, { checkRowWrite });
    expect(t.c.commitEdit('5', 'down')).toEqual({ status: 'committed' });
    expect(t.onRowsChange).toHaveBeenCalledTimes(1);
  });

  it('serverSide も書き戻しの前に見る', () => {
    const apply = vi.fn(() => 1);
    const checkRowWrite = vi.fn(() => 'だめです');
    const t = setup(undefined, { checkRowWrite, applyServerSideCellEdits: apply });
    expect(t.c.commitEdit('5', 'down')).toEqual({ status: 'rejected', message: 'だめです' });
    expect(apply).not.toHaveBeenCalled();
  });
});