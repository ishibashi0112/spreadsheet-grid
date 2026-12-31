// 追加(2.12.0 / アクセシビリティ): 「列の幅…」の欄の値の決め方を固定します。
import { describe, expect, it, vi } from 'vitest';
import {
  createColumnWidthRestorer,
  readFinalColumnWidth,
  readTypedColumnWidth,
  resolveColumnWidthLimits,
  stepColumnWidth,
} from './columnWidthBox';

describe('columnWidthBox', () => {
  it('下限と上限は見出しの右端を引くときと同じ', () => {
    expect(resolveColumnWidthLimits({})).toEqual({ min: 60, max: Number.POSITIVE_INFINITY });
    expect(resolveColumnWidthLimits({ minWidth: 80, maxWidth: 300 })).toEqual({ min: 80, max: 300 });
    expect(resolveColumnWidthLimits({ minWidth: 80, maxWidth: 40 })).toEqual({ min: 80, max: 80 });
  });

  it('1 回分は整数にしてから動かし、範囲の端で止まる', () => {
    const limits = { min: 80, max: 130 };
    expect(stepColumnWidth(120.4, 10, limits)).toBe(130);
    expect(stepColumnWidth(125, 10, limits)).toBe(130);
    expect(stepColumnWidth(85, -10, limits)).toBe(80);
  });

  it('打っている途中は範囲に入る数だけ。決定では端へ寄せ、読めない文字は null', () => {
    const limits = { min: 60, max: 300 };
    expect(readTypedColumnWidth('2', limits)).toBeNull();
    expect(readTypedColumnWidth('200', limits)).toBe(200);
    expect(readTypedColumnWidth('２００', limits)).toBe(200);
    expect(readTypedColumnWidth('999', limits)).toBeNull();
    expect(readFinalColumnWidth('2', limits)).toBe(60);
    expect(readFinalColumnWidth('999', limits)).toBe(300);
    expect(readFinalColumnWidth('', limits)).toBeNull();
    expect(readFinalColumnWidth('ひろく', limits)).toBeNull();
  });

  it('元の幅へ戻す: 決めていなかった列は、決めていない状態へ。変えていなければ何もしない', () => {
    const run = (before: Record<string, number>, after: Record<string, number>) => {
      let columnWidths = before;
      const dispatch = vi.fn();
      const restore = createColumnWidthRestorer({ getState: () => ({ columnWidths }), dispatch }, 'qty');
      columnWidths = after;
      restore();
      return dispatch.mock.calls.map(([action]) => action);
    };
    expect(run({ name: 90 }, { name: 90 })).toEqual([]);
    expect(run({ name: 90 }, { name: 95, qty: 140 })).toEqual([{ type: 'columnWidths/reset', widths: { name: 95 } }]);
    expect(run({ qty: 100 }, { qty: 140 })).toEqual([{ type: 'columnWidths/reset', widths: { qty: 100 } }]);
  });
});