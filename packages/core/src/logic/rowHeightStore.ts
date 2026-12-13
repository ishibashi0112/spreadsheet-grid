// auto-height 行の行高ストアです(prefix-sum 版 RowMetrics の供給元)。
//
// 目的(C1: auto-height 本体):
//   uniform 行高では行位置 = index*rowHeight の純算術で済みますが、auto-height では行ごとに
//   高さが異なるため prefix-sum(累積和)で rowTop/rowsHeight/rowAtContentY を提供します。
//   行数 <= AUTO_HEIGHT_MAX_ROWS の gate があるので Fenwick 不要・素の Float64Array prefix-sum で足り、
//   O(n) の前方再構築も n <= 50,000 で安価です(1.20.0 から論理全高が MAX_BODY_PX を超えた表は縦ジオメトリが
//   縮めて写すので、全高の gate はありません)。
//
// 設計:
//   - 行高の実測値は rowKey でキャッシュ(measured: Map)。filter/sort で view 順が変わっても
//     行の実体(rowKey)の内容高は不変なので、view 順の付け替えだけで再測定が不要になります。
//   - view 順の heights / prefix は buildRowHeightStore で getRowKey から引き直して構築します
//     (未測定行は estimate)。
//   - 測定 flush: setMeasuredRowHeight で measured + heights を更新し、最小変更 index から
//     rebuildPrefixFrom で prefix を 1 回だけ前方再構築します(行ごとには再構築しません)。
//   - createAutoHeightRowMetrics は store の prefix を読む RowMetrics(uniform と同契約)。
//     rowAtContentY は prefix 上の二分探索。estimate 一様・measured 空のとき uniform と一致します。

import type { GridRowKey } from '../model/gridTypes.unbound';
import type { RowMetrics } from './verticalGeometry';

export type RowHeightStore = {
  // view 行数(= heights の長さ)。
  rowCount: number;
  // 未測定行に使う 1 行の推定高さ(px)。
  estimate: number;
  // view 順の行高(measured があればその値、無ければ estimate)。
  heights: Float64Array;
  // 累積和。prefix[i] = heights[0..i-1] の和。prefix[0]=0 / prefix[rowCount]=論理全高。
  prefix: Float64Array;
  // rowKey → 実測高さ(view 非依存の永続キャッシュ)。
  measured: Map<GridRowKey, number>;
  // 追加(1.20.0 の見直し QA-7): ビュー順の行の高さの下限(getRowHeight の値。無ければ null)。測った高さもこれを下回らせません。
  lowerBounds?: Float64Array | null | undefined;
};

// prefix を [fromIndex, rowCount] の範囲で前方再構築します。
//   prefix[fromIndex] を起点に prefix[j+1] = prefix[j] + heights[j] を順に埋めます。
//   測定 flush では「最小変更 index」を渡し、1 回だけ呼びます(行ごと再構築の回避)。
export const rebuildPrefixFrom = (
  store: RowHeightStore,
  fromIndex: number,
): void => {
  const { heights, prefix, rowCount } = store;
  const from = Math.max(fromIndex, 0);
  for (let j = from; j < rowCount; j += 1) {
    prefix[j + 1] = prefix[j] + heights[j];
  }
};

// view 順(getRowKey)・estimate・既存 measured キャッシュから store を構築します。
//   heights[i] = measured.get(getRowKey(i)) ?? estimate。prefix は全域を一括構築します。
//   measured を渡すと再構築でも実測値が維持されます(view 順だけ付け替え)。
//   追加(1.20.0 / 行ごとの高さ): lowerBounds(ビュー順の行の高さの下限 = getRowHeight の値)を渡すと、行の高さはその値を下回り
//   ません(未測定の行の推定も max(estimate, 下限))。測るときの下限も同じ値です(controllers/autoHeightMeasurer の minRowHeightAt)。
export const buildRowHeightStore = (
  rowCount: number,
  estimate: number,
  getRowKey: (viewIndex: number) => GridRowKey,
  measured?: Map<GridRowKey, number>,
  lowerBounds?: Float64Array | null,
): RowHeightStore => {
  const cache = measured ?? new Map<GridRowKey, number>();
  const safeCount = Math.max(rowCount, 0);
  const heights = new Float64Array(safeCount);
  const bounds = lowerBounds && lowerBounds.length >= safeCount ? lowerBounds : null;
  for (let i = 0; i < safeCount; i += 1) {
    const cached = cache.get(getRowKey(i));
    const height = cached !== undefined ? cached : estimate;
    heights[i] = bounds !== null && bounds[i] > height ? bounds[i] : height;
  }
  // prefix[0]=0 は Float64Array 既定で 0。全域を前方構築します。
  const prefix = new Float64Array(safeCount + 1);
  const store: RowHeightStore = {
    rowCount: safeCount,
    estimate,
    heights,
    prefix,
    measured: cache,
    lowerBounds: bounds,
  };
  rebuildPrefixFrom(store, 0);
  return store;
};

// 1 行の実測高さを反映します(measured キャッシュ + heights を更新)。
//   prefix は呼び出し側が flush でまとめて rebuildPrefixFrom します(ここでは更新しません)。
//   戻り値: 高さが実際に変わったか(prefix 再構築の要否判定に使用)。
export const setMeasuredRowHeight = (
  store: RowHeightStore,
  viewIndex: number,
  rowKey: GridRowKey,
  height: number,
): boolean => {
  if (viewIndex < 0 || viewIndex >= store.rowCount) {
    return false;
  }
  // 実測値は view 非依存に保持(view 順が変わっても再測定不要)。
  store.measured.set(rowKey, height);
  // 修正(1.20.0 の見直し QA-7): 行ごとの下限(getRowHeight)を下回らせません(作り直したときの buildRowHeightStore と同じ)。
  const bound = store.lowerBounds?.[viewIndex];
  const next = bound !== undefined && bound > height ? bound : height;
  if (store.heights[viewIndex] === next) {
    return false;
  }
  store.heights[viewIndex] = next;
  return true;
};

// content-top 基準 y(論理)→ 行 index。prefix 上で「prefix[i] <= y を満たす最大 i」を
//   二分探索し [0, rowCount-1] へ clamp します。estimate 一様・measured 空のとき
//   floor(y / rowHeight) と一致します。
const rowAtContentYFromPrefix = (
  prefix: Float64Array,
  rowCount: number,
  y: number,
): number => {
  if (rowCount <= 0 || y <= 0) {
    return 0;
  }
  // prefix[rowCount] = 論理全高。これ以上は末尾行へ clamp。
  if (y >= prefix[rowCount]) {
    return rowCount - 1;
  }
  // prefix は単調非減少。不変条件 prefix[lo] <= y を保ちつつ上限を詰めます。
  let lo = 0;
  let hi = rowCount;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (prefix[mid] <= y) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  // lo は prefix[lo] <= y を満たす最大 index(y < prefix[rowCount] より lo <= rowCount-1)。
  return Math.min(Math.max(lo, 0), rowCount - 1);
};

// 累積和(prefix)を読む RowMetrics(uniform と同契約)。auto-height の行高ストアと、1.20.0 の行ごとの高さ(logic/rowHeights)が
//   使います。prefix は参照で読むので、行高ストアの in-place の前方再構築の後も新しい値を返します(totalBodyHeight だけは
//   作った時点の値)。rowTop / rowsHeight は O(1)、rowAtContentY は O(log n)。clamp は防御(正常範囲では no-op)。
export const createPrefixRowMetrics = (
  prefix: Float64Array,
  rowCount: number,
): RowMetrics => {
  return {
    rowCount,
    rowTop: (index) => prefix[Math.min(Math.max(index, 0), rowCount)],
    rowsHeight: (startInclusive, endInclusive) =>
      prefix[Math.min(Math.max(endInclusive + 1, 0), rowCount)] -
      prefix[Math.min(Math.max(startInclusive, 0), rowCount)],
    totalBodyHeight: prefix[rowCount],
    rowAtContentY: (y) => rowAtContentYFromPrefix(prefix, rowCount, y),
    // 追加(detail): セル行ぶんの高さ = 1 行の区間高(展開行なしなので detail は 0)。
    cellHeight: (index) =>
      prefix[Math.min(Math.max(index + 1, 0), rowCount)] -
      prefix[Math.min(Math.max(index, 0), rowCount)],
    detailHeight: () => 0,
  };
};

// store の prefix を読む auto-height 版 RowMetrics(uniform と同契約)。
export const createAutoHeightRowMetrics = (
  store: RowHeightStore,
): RowMetrics => createPrefixRowMetrics(store.prefix, store.rowCount);