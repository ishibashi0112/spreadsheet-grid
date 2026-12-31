// 追加(2.12.0 / アクセシビリティ): 引かずに行を動かす操作の、動かせる条件・着く所・読み上げの文を固定します。
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ROW_STEP_MOVES, type RowStepMoveInput } from './rowStepMoves';
import { DEFAULT_ROW_DRAG_LOCALE_TEXT } from '../logic/localeTextOptionalFeatures';
import type { GridColumn, RowModel } from '../model/gridTypes.unbound';

type Row = { id: string; name: string; label?: boolean };
const columns: GridColumn<Row>[] = [{ key: 'name', title: '名前', width: 100 }];
const root = document.createElement('div');
const modelOf = (rows: (Row | undefined)[], extra: Partial<RowModel<Row>> = {}): RowModel<Row> =>
  ({
    getRowCount: () => rows.length,
    getRow: (index: number) => rows[index],
    getSourceIndex: (index: number) => index,
    getRowKey: (index: number) => rows[index]?.id ?? index,
    getLabelRow: (index: number) => (rows[index]?.label ? { label: rows[index].name } : undefined),
    ...extra,
  }) as unknown as RowModel<Row>;
const rowsOf = (...names: string[]): Row[] => names.map((name) => ({ id: name, name, ...(name.startsWith('#') ? { label: true } : {}) }));
const inputOf = (rowModel: RowModel<Row>, overrides: Partial<RowStepMoveInput<Row>> = {}): RowStepMoveInput<Row> => ({
  operable: true,
  blockedByRemovedRows: false,
  rowModel,
  visibleColumns: columns,
  isRowDraggable: undefined,
  canDropAt: undefined,
  commitRowMove: vi.fn(),
  gridRootRef: { current: root },
  localeTexts: DEFAULT_ROW_DRAG_LOCALE_TEXT,
  ...overrides,
});
const spoken = () => root.querySelector('[role="status"]')?.textContent?.replace(/\u00a0/g, '');

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => (run(0), 1));
});
afterEach(() => {
  vi.unstubAllGlobals();
  root.innerHTML = '';
});

describe('ROW_STEP_MOVES.resolve', () => {
  it('隣の行へ。端・範囲の外・動かせない表では null', () => {
    const input = inputOf(modelOf(rowsOf('A', 'B', 'C')));
    expect(ROW_STEP_MOVES.resolve(input, 1, 'up')).toBe(0);
    expect(ROW_STEP_MOVES.resolve(input, 1, 'down')).toBe(2);
    expect(ROW_STEP_MOVES.resolve(input, 0, 'up')).toBeNull();
    expect(ROW_STEP_MOVES.resolve(input, 2, 'down')).toBeNull();
    expect(ROW_STEP_MOVES.resolve(input, 9, 'up')).toBeNull();
    expect(ROW_STEP_MOVES.resolve({ ...input, operable: false }, 1, 'up')).toBeNull();
  });

  it('ラベル行・まだ無い行・isRowDraggable が false の行は動かさない', () => {
    const rowModel = modelOf([...rowsOf('A', '#見出し', 'B'), undefined]);
    const isRowDraggable = vi.fn((row: Row) => row.id !== 'A');
    const input = inputOf(rowModel, { isRowDraggable });
    expect(ROW_STEP_MOVES.resolve(input, 1, 'down')).toBeNull();
    expect(ROW_STEP_MOVES.resolve(input, 3, 'up')).toBeNull();
    expect(ROW_STEP_MOVES.resolve(input, 0, 'down')).toBeNull();
    expect(isRowDraggable).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'A' }), { rowKey: 'A', sourceRowIndex: 0 });
    // 見出しは越えられる(ドラッグと同じ)。
    expect(ROW_STEP_MOVES.resolve(input, 2, 'up')).toBe(1);
  });

  it('canDropRow が断る所は飛ばして、その先の置ける所へ', () => {
    // 落とす位置は行と行の間の番号。0 と 1 の間・1 と 2 の間には置けない。
    const canDropAt = vi.fn((_from: number, slot: number) => slot !== 1 && slot !== 2);
    const input = inputOf(modelOf(rowsOf('A', 'B', 'C', 'D')), { canDropAt });
    expect(ROW_STEP_MOVES.resolve(input, 3, 'up')).toBe(0);
    expect(canDropAt.mock.calls).toEqual([
      [3, 2],
      [3, 1],
      [3, 0],
    ]);
    expect(ROW_STEP_MOVES.resolve(input, 0, 'down')).toBe(2);
    expect(ROW_STEP_MOVES.resolve({ ...input, canDropAt: () => false }, 0, 'down')).toBeNull();
  });

  it('入力行(いちばん下の空の行)より下へは動かさない', () => {
    const rowModel = modelOf(rowsOf('A', 'B', ''), { newRow: { index: 2 } } as Partial<RowModel<Row>>);
    expect(ROW_STEP_MOVES.resolve(inputOf(rowModel), 1, 'down')).toBeNull();
    expect(ROW_STEP_MOVES.resolve(inputOf(rowModel), 2, 'up')).toBeNull();
  });
});

describe('ROW_STEP_MOVES.run', () => {
  it('動かして、着いた行の番号(見出しを数えない・ページ送りは通し)を読み上げる', () => {
    const input = inputOf(modelOf(rowsOf('A', '#見出し', 'B', 'C')));
    ROW_STEP_MOVES.run(input, 2, 'down');
    expect(input.commitRowMove).toHaveBeenLastCalledWith(2, 3);
    expect(spoken()).toBe('B を 3 行目へ動かしました');
    ROW_STEP_MOVES.run(input, 3, 'up');
    expect(input.commitRowMove).toHaveBeenLastCalledWith(3, 2);
    expect(spoken()).toBe('C を 2 行目へ動かしました');
    const paged = inputOf(modelOf(rowsOf('A', 'B'), { pageStart: 50 }));
    ROW_STEP_MOVES.run(paged, 1, 'up');
    expect(paged.commitRowMove).toHaveBeenLastCalledWith(1, 0);
    expect(spoken()).toBe('B を 51 行目へ動かしました');
  });

  it('動かせないときは動かさずに理由を読み上げる', () => {
    const input = inputOf(modelOf(rowsOf('A', 'B')));
    ROW_STEP_MOVES.run(input, 0, 'up');
    expect(spoken()).toBe(DEFAULT_ROW_DRAG_LOCALE_TEXT.rowMoveBlocked);
    ROW_STEP_MOVES.run({ ...input, operable: false }, 0, 'down');
    expect(spoken()).toBe(DEFAULT_ROW_DRAG_LOCALE_TEXT.dragRowDisabled);
    ROW_STEP_MOVES.run({ ...input, operable: false, blockedByRemovedRows: true }, 0, 'down');
    expect(spoken()).toBe(DEFAULT_ROW_DRAG_LOCALE_TEXT.dragRowDisabledRemoved);
    expect(input.commitRowMove).not.toHaveBeenCalled();
  });
});