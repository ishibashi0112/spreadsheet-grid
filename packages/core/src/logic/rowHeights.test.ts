// 追加(1.20.0 / 行ごとの高さ getRowHeight): 高さの表(createRowHeightsResolver)のテストです。
import { describe, it, expect, vi } from 'vitest';
import type { GridRowKey, RowModel } from '../model/gridTypes.unbound';
import { readRowHeightValue, resolveRowHeightValue, type RowHeightFn } from './rowHeights';
import { createRowHeightsResolver } from './rowHeightsResolver';

type Row = { id: number; lines: number };

const makeRows = (count: number): Row[] => Array.from({ length: count }, (_, i) => ({ id: i + 1, lines: (i % 3) + 1 }));

const makeModel = (rows: Row[], extra: Partial<RowModel<Row>> = {}): RowModel<Row> => ({
  getRowCount: () => rows.length,
  getRow: (i) => rows[i],
  getSourceIndex: (i) => i,
  getRowKey: (i) => rows[i]?.id ?? -i,
  ...extra,
});

const byLines: RowHeightFn<Row> = (row) => 20 * row.lines;

describe('readRowHeightValue / resolveRowHeightValue', () => {
  it('有限の正の数だけを高さとして読む', () => {
    expect(readRowHeightValue(48)).toBe(48);
    expect(readRowHeightValue(0.5)).toBe(0.5);
    for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, '40', null, undefined, {}]) {
      expect(readRowHeightValue(bad)).toBeUndefined();
    }
  });

  it('関数が無い・使えない値は rowHeight(固定行に使う)', () => {
    const row: Row = { id: 1, lines: 2 };
    const ctx = { rowIndex: 0, rowKey: 1 as GridRowKey, pinned: 'top' as const };
    expect(resolveRowHeightValue(undefined, row, ctx, 32)).toBe(32);
    expect(resolveRowHeightValue(byLines, row, ctx, 32)).toBe(40);
    expect(resolveRowHeightValue(() => undefined, row, ctx, 32)).toBe(32);
    const seen = vi.fn(() => 50);
    resolveRowHeightValue(seen, row, ctx, 32);
    expect(seen).toHaveBeenCalledWith(row, ctx);
  });
});

describe('createRowHeightsResolver', () => {
  it('行ごとの高さと累積和・行メトリクスを作る(ctx は表示の番号と行のキー)', () => {
    const rows = makeRows(5);
    const fn = vi.fn(byLines);
    const table = createRowHeightsResolver<Row>()({ rowModel: makeModel(rows), rowCount: 5, rowHeight: 32, getRowHeight: fn });
    expect(Array.from(table.heights)).toEqual([20, 40, 60, 20, 40]);
    expect(Array.from(table.prefix)).toEqual([0, 20, 60, 120, 140, 180]);
    expect(table.metrics.totalBodyHeight).toBe(180);
    expect(table.metrics.rowTop(3)).toBe(120);
    expect(table.metrics.cellHeight(2)).toBe(60);
    expect(table.metrics.rowsHeight(1, 2)).toBe(100);
    expect(table.metrics.rowAtContentY(119)).toBe(2);
    expect(table.metrics.rowAtContentY(120)).toBe(3);
    expect(fn).toHaveBeenCalledTimes(5);
    expect(fn).toHaveBeenNthCalledWith(3, rows[2], { rowIndex: 2, rowKey: 3 });
    expect(table.invalidValue).toBeUndefined();
  });

  it('undefined・使えない値は rowHeight(使えない値は invalidValue に 1 つ控える)', () => {
    const rows = makeRows(4);
    const values: unknown[] = [undefined, 0, 'big', 50];
    const fn = ((_row: Row, ctx: { rowIndex: number }) => values[ctx.rowIndex]) as unknown as RowHeightFn<Row>;
    const table = createRowHeightsResolver<Row>()({ rowModel: makeModel(rows), rowCount: 4, rowHeight: 32, getRowHeight: fn });
    expect(Array.from(table.heights)).toEqual([32, 32, 32, 50]);
    expect(table.invalidValue).toBe(0);
  });

  it('データの行でない行(グループ行・ラベル行・入力行・読み込む前の行)は呼ばずに rowHeight', () => {
    const rows = makeRows(3);
    // ビュー: [行 0, (グループ行), 行 1, (読み込む前), 行 2]
    const view: (Row | undefined)[] = [rows[0], undefined, rows[1], undefined, rows[2]];
    const fn = vi.fn(byLines);
    const table = createRowHeightsResolver<Row>()({
      rowModel: makeModel(view as Row[], { getRowKey: (i) => `k${i}` }),
      rowCount: 5,
      rowHeight: 32,
      getRowHeight: fn,
    });
    expect(Array.from(table.heights)).toEqual([20, 32, 40, 32, 60]);
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('差分の表示の削除の行は baseline の行で呼ぶ', () => {
    const rows = makeRows(2);
    const removed: Row = { id: 99, lines: 3 };
    const view: (Row | undefined)[] = [rows[0], undefined, rows[1]];
    const table = createRowHeightsResolver<Row>()({
      rowModel: makeModel(view as Row[], { getRemovedRow: (i) => (i === 1 ? removed : undefined) }),
      rowCount: 3,
      rowHeight: 32,
      getRowHeight: byLines,
    });
    expect(Array.from(table.heights)).toEqual([20, 60, 40]);
  });

  it('ページ送りでは ctx.rowIndex は全ページの通し番号', () => {
    const rows = makeRows(3);
    const fn = vi.fn(byLines);
    createRowHeightsResolver<Row>()({
      rowModel: makeModel(rows, { pageStart: 50 }),
      rowCount: 3,
      rowHeight: 32,
      getRowHeight: fn,
    });
    expect(fn.mock.calls.map((call) => call[1].rowIndex)).toEqual([50, 51, 52]);
  });

  it('作り直しでは同じ行のオブジェクトを呼ばず、変わった行(書き込みで作り直した行)だけ呼ぶ', () => {
    const resolve = createRowHeightsResolver<Row>();
    const rows = makeRows(1000);
    const fn = vi.fn(byLines);
    resolve({ rowModel: makeModel(rows), rowCount: rows.length, rowHeight: 32, getRowHeight: fn });
    expect(fn).toHaveBeenCalledTimes(1000);
    fn.mockClear();
    // 1 行だけ書き換え(新しいオブジェクト)。
    const next = rows.slice();
    next[500] = { ...rows[500], lines: 5 };
    const table = resolve({ rowModel: makeModel(next), rowCount: next.length, rowHeight: 32, getRowHeight: fn });
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn.mock.calls[0][0]).toBe(next[500]);
    expect(table.heights[500]).toBe(100);
    // 並べ替え(同じオブジェクトの並びだけ変わる)では呼ばない。
    fn.mockClear();
    const reversed = next.slice().reverse();
    const sorted = resolve({ rowModel: makeModel(reversed), rowCount: reversed.length, rowHeight: 32, getRowHeight: fn });
    expect(fn).not.toHaveBeenCalled();
    expect(sorted.heights[999 - 500]).toBe(100);
    expect(sorted.metrics.totalBodyHeight).toBe(table.metrics.totalBodyHeight);
  });

  it('関数か rowHeight が変わったら全部呼び直す(控えを捨てる)', () => {
    const resolve = createRowHeightsResolver<Row>();
    const rows = makeRows(10);
    const fnA = vi.fn(byLines);
    resolve({ rowModel: makeModel(rows), rowCount: 10, rowHeight: 32, getRowHeight: fnA });
    const fnB = vi.fn((row: Row) => 10 * row.lines);
    const tableB = resolve({ rowModel: makeModel(rows), rowCount: 10, rowHeight: 32, getRowHeight: fnB });
    expect(fnB).toHaveBeenCalledTimes(10);
    expect(tableB.heights[1]).toBe(20);
    // rowHeight が変わると、undefined を返した行の高さも変わるので呼び直す。
    const fnC = vi.fn((row: Row) => (row.lines === 1 ? undefined : 30));
    resolve({ rowModel: makeModel(rows), rowCount: 10, rowHeight: 32, getRowHeight: fnC });
    fnC.mockClear();
    const tableC = resolve({ rowModel: makeModel(rows), rowCount: 10, rowHeight: 40, getRowHeight: fnC });
    expect(fnC).toHaveBeenCalledTimes(10);
    expect(tableC.heights[0]).toBe(40);
  });

  it('行の数が 0 / rowCount が行モデルより少ないとき', () => {
    const resolve = createRowHeightsResolver<Row>();
    const empty = resolve({ rowModel: makeModel([]), rowCount: 0, rowHeight: 32, getRowHeight: byLines });
    expect(empty.metrics.totalBodyHeight).toBe(0);
    expect(Array.from(empty.prefix)).toEqual([0]);
    const rows = makeRows(5);
    const part = resolve({ rowModel: makeModel(rows), rowCount: 2, rowHeight: 32, getRowHeight: byLines });
    expect(Array.from(part.heights)).toEqual([20, 40]);
  });

  it('100 万行の作り直し(1 行だけ変えた後)が実用の時間で終わる', () => {
    const resolve = createRowHeightsResolver<Row>();
    const rows = makeRows(1_000_000);
    resolve({ rowModel: makeModel(rows), rowCount: rows.length, rowHeight: 32, getRowHeight: byLines });
    const next = rows.slice();
    next[123_456] = { ...rows[123_456], lines: 9 };
    const started = performance.now();
    const table = resolve({ rowModel: makeModel(next), rowCount: next.length, rowHeight: 32, getRowHeight: byLines });
    const elapsed = performance.now() - started;
    expect(table.heights[123_456]).toBe(180);
    // 目安(CI の遅いマシンでも落ちない大きさ)。実測はコミットのメモに書く。
    expect(elapsed).toBeLessThan(2_000);
    console.info(`[rowHeights] 100 万行の作り直し ${elapsed.toFixed(1)}ms`);
  });
});