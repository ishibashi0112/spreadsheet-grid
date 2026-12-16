// 追加(1.20.0 / 行ごとの高さ getRowHeight): 関数で決める行ごとの高さの表です(React 非依存)。
//   ビュー順の行ごとに getRowHeight(row, ctx) を呼び、高さ(heights)と累積和(prefix)を Float64Array で持ちます。行メトリクスは
//   auto-height と同じ prefix-sum 版(logic/rowHeightStore の createPrefixRowMetrics)で、縦ジオメトリは
//   computeAutoHeightVerticalGeometry(論理全高が上限を超えたら縮めて写す)が窓出しします。行の数の上限はありません。
//   - 関数を呼ぶのはデータの行だけです(getRow が行を返す行。差分の表示の削除の行は baseline の行)。グループ行・ラベル行・
//     入力行・serverSide の読み込む前の行・読み込み中の骨組みの行は rowHeight(ラベル行の高さは縦レイアウトが labelRow.height で
//     上書きする)。
//   - 返した値が数でない / 0 以下 / undefined の行は rowHeight です。
//   - 高さは行のオブジェクトごとに控え(WeakMap)、rows か関数(か rowHeight)が変わったときだけ呼び直します: 関数と rowHeight が
//     同じなら、前と同じ行のオブジェクトは呼ばずに控えた値を使い、変わった行(書き込みで作り直された行)だけ呼びます。並べ替え・
//     絞り込みでは呼び直しません(行の位置 ctx.rowIndex で高さを変える関数は、並びが変わっても前の値のまま = ドキュメントに書く)。
import type { GridRowKey, RowModel } from '../model/gridTypes.unbound';
import { createPrefixRowMetrics } from './rowHeightStore';
import type { RowMetrics } from './verticalGeometry';

// getRowHeight の 2 つ目の引数(公開の型 GridRowHeightContext と同じ形)。
export type RowHeightContext = {
  // 行の番号(表示の並びの通し番号。ページ送りのときもすべてのページの通し番号)。固定行は固定行の配列の中の番号。
  rowIndex: number;
  rowKey: GridRowKey;
  // 固定行の行のとき 'top' / 'bottom'(本体の行では undefined)。
  pinned?: 'top' | 'bottom' | undefined;
};

export type RowHeightFn<T> = (row: T, ctx: RowHeightContext) => number | null | undefined;

export type RowHeightsTable = {
  rowCount: number;
  // ビュー順の行の高さ(px)。
  heights: Float64Array;
  // 累積和。prefix[i] = heights[0..i-1] の和。prefix[rowCount] = 論理全高。
  prefix: Float64Array;
  metrics: RowMetrics;
  // 関数が返した値のうち、使えなかった値(数でない・0 以下)があったか(開発時の警告に使う)。
  invalidValue: unknown;
};

export type RowHeightsInput<T extends object> = {
  rowModel: RowModel<T>;
  rowCount: number;
  rowHeight: number;
  getRowHeight: RowHeightFn<T>;
};

// 関数の値を高さとして読む(使えない値は undefined)。
export const readRowHeightValue = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;

// 行 1 つの高さ(固定行など、表の外の行にも使う)。
export const resolveRowHeightValue = <T,>(
  getRowHeight: RowHeightFn<T> | undefined,
  row: T,
  ctx: RowHeightContext,
  rowHeight: number,
): number => (getRowHeight ? (readRowHeightValue(getRowHeight(row, ctx)) ?? rowHeight) : rowHeight);

// 固定行(pinnedTopRows / pinnedBottomRows)の行ごとの高さ(関数が無ければ null = どの行も rowHeight)。
export const resolvePinnedRowHeights = <T,>(
  rows: readonly T[] | null,
  position: 'top' | 'bottom',
  getRowHeight: RowHeightFn<T> | undefined,
  rowHeight: number,
  rowKeyGetter: (row: T, index: number) => GridRowKey,
): number[] | null =>
  rows === null || getRowHeight === undefined
    ? null
    : rows.map((row, index) =>
        resolveRowHeightValue(getRowHeight, row, { rowIndex: index, rowKey: rowKeyGetter(row, index), pinned: position }, rowHeight),
      );

// 追加(1.20.0 の見直し QB-5): 固定行の高さの配列を、中身が同じなら前の配列のまま返す関数を作ります(関数をその場で書いた
//   getRowHeight / rowKeyGetter でも、描くたびに新しい配列を渡して固定行を描き直さない)。
export const sameRowHeights = (a: readonly number[] | null, b: readonly number[] | null): boolean =>
  a === b || (a !== null && b !== null && a.length === b.length && a.every((value, index) => value === b[index]));

export const createStableRowHeights = () => {
  let prev: number[] | null = null;
  return (next: number[] | null): number[] | null => {
    if (sameRowHeights(prev, next)) {
      return prev;
    }
    prev = next;
    return next;
  };
};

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