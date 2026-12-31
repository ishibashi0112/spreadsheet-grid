// 追加(2.12.0 / アクセシビリティ): 列メニューの「列の幅…」で出す、幅を打つ欄の値の決め方です(React 非依存。React 版・Solid 版の
//   ColumnWidthBox が使う)。引かずに幅を変えるための画面で、変えた値はその場で表に効きます。
//   - 下限と上限は見出しの右端を引くときと同じ(minWidth を省いた列は 60、maxWidth を省いた列は上限なし)。
//   - 打った文字は、その範囲に入る数のときだけ表に効かせます(「120」を「200」へ打ち直す途中の「2」「20」で縮めない)。
//     決定では範囲の端へ寄せ、読めない文字なら今の幅のままにします。
import { gridActions, type GridUiAction } from '../model/gridActions';
import type { GridUiState } from '../model/gridTypes.core';
import { parseNumberText } from './editorValues';
import { ownValue } from '../utils/ownValue';

// ↑↓ と − ＋ の 1 回分(px)。
export const COLUMN_WIDTH_STEP = 10;
const DEFAULT_MIN_WIDTH = 60;

export type ColumnWidthLimits = { min: number; max: number };

export const resolveColumnWidthLimits = (column: {
  minWidth?: number | undefined;
  maxWidth?: number | undefined;
}): ColumnWidthLimits => {
  const min = column.minWidth ?? DEFAULT_MIN_WIDTH;
  return { min, max: Math.max(min, column.maxWidth ?? Number.POSITIVE_INFINITY) };
};

const clampWidth = (width: number, { min, max }: ColumnWidthLimits): number => Math.min(max, Math.max(min, width));

const readWidth = (text: string): number | null => {
  const value = parseNumberText(text);
  return value === null || !Number.isFinite(value) ? null : Math.round(value);
};

export const stepColumnWidth = (width: number, step: number, limits: ColumnWidthLimits): number =>
  clampWidth(Math.round(width) + step, limits);

// 打っている途中の文字: 範囲に入る数だけ(ほかは null = 表の幅を変えない)。
export const readTypedColumnWidth = (text: string, limits: ColumnWidthLimits): number | null => {
  const width = readWidth(text);
  return width !== null && width === clampWidth(width, limits) ? width : null;
};

// 決定したとき: 範囲の外なら端へ寄せる。読めなければ null。
export const readFinalColumnWidth = (text: string, limits: ColumnWidthLimits): number | null => {
  const width = readWidth(text);
  return width === null ? null : clampWidth(width, limits);
};

type WidthStore = {
  getState: () => Pick<GridUiState, 'columnWidths'>;
  dispatch: (action: GridUiAction) => void;
};

// 欄を開いたときの幅へ戻す関数(Escape)。幅を決めていなかった列(flex など)は、決めていない状態へ戻します。
export const createColumnWidthRestorer = (store: WidthStore, columnKey: string): (() => void) => {
  const saved = ownValue(store.getState().columnWidths, columnKey);
  return () => {
    const { columnWidths } = store.getState();
    if (ownValue(columnWidths, columnKey) === saved) {
      return;
    }
    const next = { ...columnWidths };
    if (saved === undefined) {
      delete next[columnKey];
    } else {
      next[columnKey] = saved;
    }
    store.dispatch(gridActions.resetColumnWidths(next));
  };
};