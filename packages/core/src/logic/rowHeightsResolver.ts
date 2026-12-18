// 追加(後から読む入口 2026-12-17): 行ごとの高さの表を作る部分です(getRowHeight の機能の部品だけが使う)。logic/rowHeights から
//   分けました。本体(固定行の高さ・高さの配列の比べ方)は rowHeights だけを使い、ここは後から読む入口 /lazy では
//   getRowHeight を書いた表のときだけ読み込まれます(束ねる道具はファイルの単位で置き場所を決めるため)。
import { createPrefixRowMetrics } from './rowHeightStore';
import { readRowHeightValue, type RowHeightFn, type RowHeightsInput, type RowHeightsTable } from './rowHeights';

// 型だけの宣言です(ブラウザに process は無く、利用側のバンドラが process.env.NODE_ENV を文字列へ置き換える)。
declare const process: { env: { NODE_ENV?: string } };

// 高さの表を作る関数を返します(グリッドごとに 1 つ。控えを持つ)。
//   控えは 2 段: 前の表と同じ位置に同じ行のオブジェクトがあればその高さ(書き込み 1 つの後の作り直しはほぼこれで済む。
//   100 万行で約 15ms)、位置が変わった行は行のオブジェクトごとの控え(WeakMap。並べ替えの後)、どちらにも無ければ関数を呼びます。
export const createRowHeightsResolver = <T extends object,>() => {
  let cacheFn: RowHeightFn<T> | null = null;
  let cacheBase = 0;
  let cache = new WeakMap<object, number>();
  // 前の表の位置ごとの行(その場で書き換えて使い回す)と高さ。
  const prevRows: (T | undefined)[] = [];
  let prevHeights: Float64Array | null = null;
  let warnedInvalid = false;
  return (input: RowHeightsInput<T>): RowHeightsTable => {
    const { rowModel, rowHeight, getRowHeight } = input;
    if (cacheFn !== getRowHeight || cacheBase !== rowHeight) {
      cacheFn = getRowHeight;
      cacheBase = rowHeight;
      cache = new WeakMap();
      prevRows.length = 0;
      prevHeights = null;
    }
    const rowCount = Math.max(input.rowCount, 0);
    const heights = new Float64Array(rowCount);
    const prefix = new Float64Array(rowCount + 1);
    const pageStart = rowModel.pageStart ?? 0;
    const getRemovedRow = rowModel.getRemovedRow;
    const previous = prevHeights;
    const previousCount = previous ? Math.min(prevRows.length, previous.length) : 0;
    let invalidValue: unknown = undefined;
    for (let i = 0; i < rowCount; i += 1) {
      let height = rowHeight;
      let row = rowModel.getRow(i) as T | undefined;
      if (row === undefined && getRemovedRow) {
        row = getRemovedRow(i);
      }
      if (row !== undefined && row !== null) {
        if (i < previousCount && prevRows[i] === row && previous) {
          height = previous[i];
        } else {
          const cacheable = typeof row === 'object';
          const cached = cacheable ? cache.get(row as object) : undefined;
          if (cached !== undefined) {
            height = cached;
          } else {
            const value = getRowHeight(row, { rowIndex: i + pageStart, rowKey: rowModel.getRowKey(i) });
            const read = readRowHeightValue(value);
            if (read !== undefined) {
              height = read;
            } else if (value !== undefined && value !== null && invalidValue === undefined) {
              invalidValue = value;
            }
            if (cacheable) {
              cache.set(row as object, height);
            }
          }
        }
      }
      prevRows[i] = row ?? undefined;
      heights[i] = height;
      prefix[i + 1] = prefix[i] + height;
    }
    prevRows.length = rowCount;
    prevHeights = heights;
    // 正の数でも null / undefined でもない値(文字列の '40px'・0・NaN ほか)は既定の高さにし、開発時に 1 回だけ知らせます。
    if (process.env.NODE_ENV !== 'production' && invalidValue !== undefined && !warnedInvalid) {
      warnedInvalid = true;
      console.warn(
        `[SpreadsheetGrid] getRowHeight が正の数でない値を返したので、その行は rowHeight の高さにしました: ${String(invalidValue)}\n` +
          `[SpreadsheetGrid] getRowHeight returned a value that is not a positive number, so the row uses rowHeight: ${String(invalidValue)}`,
      );
    }
    return { rowCount, heights, prefix, metrics: createPrefixRowMetrics(prefix, rowCount), invalidValue };
  };
};

export type RowHeightsResolver<T extends object> = ReturnType<typeof createRowHeightsResolver<T>>;