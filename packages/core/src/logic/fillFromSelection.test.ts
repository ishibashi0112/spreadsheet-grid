// 追加(2.12.0 / アクセシビリティ): 選んだ範囲を「元の値」と「埋める空のセル」に分ける判定のテストです。
import { describe, expect, it, vi } from 'vitest';
import { resolveFillFromSelection } from './fillFromSelection';
import type { GridColumn, RowModel } from '../model/gridTypes.unbound';

type Cell = number | string | null | undefined | string[];
type Row = Record<string, Cell>;
const KEYS = ['a', 'b', 'c', 'd'];
const columns: GridColumn<Row>[] = KEYS.map((key) => ({ key, title: key, width: 80 }));
const plan = (
  cells: (Cell[] | 'label' | 'unloaded')[],
  range: [number, number, number, number],
  canWriteCell: (row: number, col: number) => boolean = () => true,
) => {
  const getRow = vi.fn((index: number): Row | undefined => {
    const line = cells[index];
    return Array.isArray(line) ? Object.fromEntries(line.map((value, col) => [KEYS[col], value])) : line === 'label' ? { a: '見出し' } : undefined;
  });
  const rowModel = {
    getRowCount: () => cells.length,
    getRow,
    getSourceIndex: (index: number) => index,
    getRowKey: (index: number) => index,
    getLabelRow: (index: number) => (cells[index] === 'label' ? { label: '見出し' } : undefined),
  } as unknown as RowModel<Row>;
  const [startRow, startCol, endRow, endCol] = range;
  const result = resolveFillFromSelection<Row>({
    range: { startRow, endRow, startCol, endCol },
    rowModel,
    columns,
    canWriteCell: (row, col) => canWriteCell(row, col),
  });
  return { result, getRow };
};

describe('resolveFillFromSelection', () => {
  it('上の行に値があり、残りが空なら下へ', () => {
    const { result } = plan([[10], [20], [null], [''], [null]], [0, 0, 4, 0]);
    expect(result?.source).toEqual({ startRow: 0, endRow: 1, startCol: 0, endCol: 0 });
    expect(result?.target).toEqual({ direction: 'down', range: { startRow: 2, endRow: 4, startCol: 0, endCol: 0 } });
    expect(result?.preview.target.range).toEqual({ startRow: 2, endRow: 3, startCol: 0, endCol: 0 });
  });

  it('左の列に値があり、残りが空なら右へ', () => {
    const { result } = plan(
      [
        [1, 2, null, null],
        [5, 6, null, null],
      ],
      [0, 0, 1, 3],
    );
    expect(result?.source).toEqual({ startRow: 0, endRow: 1, startCol: 0, endCol: 1 });
    expect(result?.target).toEqual({ direction: 'right', range: { startRow: 0, endRow: 1, startCol: 2, endCol: 3 } });
  });

  it('下へも右へも埋められる形(左上だけに値)は下へ', () => {
    expect(
      plan(
        [
          [1, null],
          [null, null],
        ],
        [0, 0, 1, 1],
      ).result?.target.direction,
    ).toBe('down');
  });

  it('埋める先に値があれば埋めない(上書きしない)。全部空・全部値・1 セルも同じ', () => {
    expect(plan([[1], [null], [3]], [0, 0, 2, 0]).result).toBeNull();
    expect(plan([[null], [null]], [0, 0, 1, 0]).result).toBeNull();
    expect(plan([[1], [2]], [0, 0, 1, 0]).result).toBeNull();
    expect(plan([[1]], [0, 0, 0, 0]).result).toBeNull();
    expect(plan([[null], [1], [null]], [0, 0, 2, 0]).result).toBeNull();
  });

  it('書けない列(ID など)に値が入っていても、書ける列だけで見る', () => {
    const { result } = plan(
      [
        ['P-1', 10],
        ['P-2', null],
        ['P-3', null],
      ],
      [0, 0, 2, 1],
      (_row, col) => col === 1,
    );
    expect(result?.target).toEqual({ direction: 'down', range: { startRow: 1, endRow: 2, startCol: 0, endCol: 1 } });
    // どの列も書けなければ埋めない。
    expect(plan([[10], [null]], [0, 0, 1, 0], () => false).result).toBeNull();
  });

  it('ラベル行は飛ばし、空の配列(複数選択)は空と見る', () => {
    expect(plan([[1], 'label', [null], [[]]], [0, 0, 3, 0]).result?.target.range).toEqual({
      startRow: 1,
      endRow: 3,
      startCol: 0,
      endCol: 0,
    });
  });

  it('まだ読み込んでいない行に当たったら埋めない', () => {
    expect(plan([[1], 'unloaded', [null]], [0, 0, 2, 0]).result).toBeNull();
    expect(plan(['unloaded', [null]], [0, 0, 1, 0]).result).toBeNull();
  });

  it('値で埋まった大きな範囲は途中で読むのをやめる', () => {
    const { result, getRow } = plan(
      Array.from({ length: 5000 }, () => [1]),
      [0, 0, 4999, 0],
    );
    expect(result).toBeNull();
    expect(getRow.mock.calls.length).toBeLessThan(3000);
  });

  it('いちばん下の行だけ書けない列に値があるときは埋めない(途中の値を上書きしない)', () => {
    // 予定 100,空,空,空 / 実績 11,22,33,44 で、最後の行の実績だけが書けない表。
    const cells: Cell[][] = [
      [100, 11],
      [null, 22],
      [null, 33],
      [null, 44],
    ];
    expect(plan(cells, [0, 0, 3, 1], (row, col) => !(row === 3 && col === 1)).result).toBeNull();
  });
});