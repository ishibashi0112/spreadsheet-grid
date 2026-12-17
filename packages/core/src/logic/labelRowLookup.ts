// 追加(後から読む入口 2026-12-17): ラベル行のある表で、本体(行番号・貼り付け・並びの比べ方・下部バー)が使う小さな関数です。
//   logic/labelRows から分けました。ラベル行の表を組み立てる部分(labelRows)は機能の部品だけが読むので、後から読む入口 /lazy
//   ではラベル行を書いた表のときだけ読み込まれます(束ねる道具はファイルの単位で置き場所を決めるため)。
import type { RowModel } from '../model/gridTypes.unbound';

// order が baseOrder と同じ並びか(長さ・各要素の一致)。ラベル行あり時の行ドラッグ恒等判定に使います。
export const isSameOrder = (order: ArrayLike<number>, baseOrder: ArrayLike<number>): boolean => {
  if (order.length !== baseOrder.length) {
    return false;
  }
  for (let i = 0; i < order.length; i += 1) {
    if (order[i] !== baseOrder[i]) {
      return false;
    }
  }
  return true;
};

// index 未満のラベル行 view index の個数(= 二分探索 lower_bound)。
export const countLabelsBefore = (labelViewIndexes: ArrayLike<number>, viewIndex: number): number => {
  let lo = 0;
  let hi = labelViewIndexes.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (labelViewIndexes[mid] < viewIndex) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return lo;
};

// データ行の通し番号(1 始まり。ラベル行を飛ばして数える)。viewIndex がラベル行のときは
//   「その直前までのデータ行数 + 1」= 次のデータ行の番号を返します(呼び出し側はラベル行では使わない想定)。
export const resolveDataRowNumber = (labelViewIndexes: ArrayLike<number>, viewIndex: number): number =>
  viewIndex - countLabelsBefore(labelViewIndexes, viewIndex) + 1;

// 貼り付け先の view index 列を解決します。startViewIndex から count 行ぶん、ラベル行を読み飛ばして
//   データ行の view index を集めます。viewRowCount 以降(末尾追記ぶん)はラベル行が無いものとして
//   連番で埋めます(clipboardController の appendBase 計算と同じ index 空間)。
//   変更(1.0.1 / 実アプリの総点検 AP-04): 行グルーピングのグループ行も読み飛ばします(グループ行に当たった値が捨てられ、
//   後ろの値がずれていた)。
export const isPasteSkippedRow = <T extends object,>(rowModel: RowModel<T>, viewIndex: number): boolean =>
  rowModel.getLabelRow?.(viewIndex) !== undefined || rowModel.getGroupRow?.(viewIndex) !== undefined;

export const resolvePasteTargetViewIndexes = <T extends object,>(
  rowModel: RowModel<T>,
  startViewIndex: number,
  count: number,
): number[] => {
  const targets: number[] = [];
  const viewRowCount = rowModel.getRowCount();
  let viewIndex = startViewIndex;
  while (targets.length < count) {
    if (viewIndex >= viewRowCount || !isPasteSkippedRow(rowModel, viewIndex)) {
      targets.push(viewIndex);
    }
    viewIndex += 1;
  }
  return targets;
};

// 追加(1.0.1 / AP-02): from 以降の最初のデータ行(ラベル行・グループ行でない行)。無ければ from。
export const findFirstPasteRow = <T extends object,>(rowModel: RowModel<T>, from: number): number => {
  const viewRowCount = rowModel.getRowCount();
  for (let viewIndex = from; viewIndex < viewRowCount; viewIndex += 1) {
    if (!isPasteSkippedRow(rowModel, viewIndex)) {
      return viewIndex;
    }
  }
  return from;
};