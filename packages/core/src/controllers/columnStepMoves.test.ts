// 追加(2.12.0 / アクセシビリティ): 引かずに列を動かす操作の、項目の一覧と読み上げの文を固定します。
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COLUMN_STEP_MOVES } from './columnStepMoves';
import {
  buildColumnGroupTree,
  resolveColumnDragItem,
  resolveColumnGroupDragItem,
  resolveColumnGroupDropPlacement,
} from '../logic/columnGroups';
import type { GridPaneLayout } from '../logic/geometry';
import { DEFAULT_COLUMN_REORDER_LOCALE_TEXT } from '../logic/localeTextFeatures';
import type { GridColumn } from '../model/gridTypes.unbound';

type Row = Record<string, unknown>;
const columns: GridColumn<Row>[] = ['name', 'plan', 'actual', 'note'].map((key) => ({ key, title: key.toUpperCase(), width: 100 }));
const paneLayout = {
  left: { entries: [], totalWidth: 0 },
  center: { entries: columns.map((column, logicalIndex) => ({ column, logicalIndex })), totalWidth: 400 },
  right: { entries: [], totalWidth: 0 },
} as unknown as GridPaneLayout<Row>;
const columnGroups = {
  tree: buildColumnGroupTree([{ key: 'q1', title: 'Q1', children: ['plan', 'actual'] }])!,
  resolveColumnDragItem,
  resolveColumnGroupDragItem,
  resolveColumnGroupDropPlacement,
};
const root = document.createElement('div');
const target = { columns, columnGroups, gridRootRef: { current: root }, localeTexts: DEFAULT_COLUMN_REORDER_LOCALE_TEXT };

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => (run(0), 1));
});
afterEach(() => {
  vi.unstubAllGlobals();
  root.innerHTML = '';
});

describe('COLUMN_STEP_MOVES', () => {
  it('項目はその列、続けて入っているグループ', () => {
    const input = { columns, paneLayout, columnGroups };
    expect(COLUMN_STEP_MOVES.list(input, 'name')).toEqual([{ canMoveLeft: false, canMoveRight: true }]);
    expect(COLUMN_STEP_MOVES.list(input, 'plan')).toEqual([
      { canMoveLeft: false, canMoveRight: true },
      { groupKey: 'q1', groupTitle: 'Q1', canMoveLeft: true, canMoveRight: true },
    ]);
    expect(COLUMN_STEP_MOVES.list({ columns, paneLayout }, 'plan')).toEqual([{ canMoveLeft: true, canMoveRight: true }]);
  });

  it('動かして、着いた列の番号を読み上げる(行番号の列を 1 と数える)。動かせなければその旨', () => {
    const move = vi.fn(() => 1 as number | null);
    COLUMN_STEP_MOVES.run(move, target, 'name', 'right');
    expect(move).toHaveBeenCalledWith('name', 'right', undefined);
    const region = root.querySelector('[role="status"]')!;
    expect(region.textContent).toBe('NAME を 3 列目へ動かしました');
    COLUMN_STEP_MOVES.run(move, target, 'plan', 'left', 'q1');
    expect(region.textContent).toBe('Q1 を 3 列目へ動かしました');
    COLUMN_STEP_MOVES.run(() => null, target, 'name', 'left');
    expect(region.textContent).toBe('これより先へは動かせません');
    // 同じ文が続いても中身が変わる(支援技術がもう一度読む)。
    COLUMN_STEP_MOVES.run(() => null, target, 'name', 'left');
    expect(region.textContent).toBe('これより先へは動かせません\u00a0');
    expect(root.querySelectorAll('[role="status"]')).toHaveLength(1);
  });
});