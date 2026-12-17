// 追加(大量行の速さ / P3-02): 列の数の集計(個数・合計・最小・最大)を、元の行を区切りに分けて区切りごとに持つ部品です(React 非依存)。
//   - 合計行(logic/totalRow)の組み込みの集計と、条件付き書式(logic/conditionalFormat)の最小・最大が使います。これまでは行が 1 行でも
//     変わると 100 万行をすべて数え直していて、並べ替えた 100 万行の表を毎秒 50 行ずつ書き換えると 1 回の更新に約 0.7 秒かかっていました。
//   - 対象の行は「元の行(rows)のうち order に入っている行」です。
//   - 変わった区切りの見つけ方: 前の rows と今の rows を 1 行ずつ同じオブジェクトか比べ、入っている行の印(order)も比べます。
//     変わった区切りは毎回区切りの最初から数え直すので、足し引きの誤差はたまりません(結果は区切りの合計を足した数)。
//   - 区切りだけを数え直すのは「rows が新しい配列で、前と違うオブジェクトの行がある(または長さが変わった)」ときだけです。
//     rows が前と同じ配列で order だけが変わった(並べ替え・絞り込み・グループの開閉)ときと、配列は新しいのに違うオブジェクトが
//     1 つも無い(行をその場で書き換えたかもしれない)ときは、今までどおりすべて数え直します(同じ配列のまま行を書き換えてから
//     絞り込んでも合う。2.0.2 と同じ)。一部の行だけをその場で書き換えて、ほかを新しいオブジェクトにした新しい配列は、書き換えた行が
//     数え直されません(ドキュメントに「変えた行は新しいオブジェクトで」と書く。React 版はもともと同じオブジェクトの行を描き直しません)。
//   - 列の集合(columnsKey)が変わったら、すべて数え直します(列の読み方が変わったかもしれないため。今までと同じ)。
//   - 区切りごとの値は列ごとに 1 つの Float64Array に 4 つずつ(数として数えた値の数・合計・最小・最大)持ちます。
import type { RowOrder } from './filtering';

// 区切りの行の数は 2 の累乗(1 << BLOCK_SHIFT = 256 行)。変わった行がばらばらにあっても、数え直すのは変わった区切りの行だけです。
const BLOCK_SHIFT = 8;

// 列の読み方です。数として数える値なら有限の数、数えない値なら undefined を返します(合計行は logic/aggregation の
//   toAggregatableNumber、条件付き書式は有限の number だけ)。
export type BlockStatsColumn<T> = (row: T) => number | undefined;

// 列ごとの結果です。count は対象の行の数(値の有無に関係なく。合計行の count と同じ)、numericCount は数として数えた値の数。
//   numericCount が 0 のとき min / max は ±Infinity、sum は 0 です(logic/aggregation の BuiltinAggAccumulator と同じ形)。
export type BlockStatsTotals = {
  count: number;
  numericCount: number;
  sum: number;
  min: number;
  max: number;
};

export type BlockStatsTracker<T> = {
  // rows のうち order に入っている行の、columns の列ごとの集計です。columnsKey が前と同じ(Object.is)なら columns も同じ読み方とみなします。
  update: (
    rows: readonly T[],
    order: RowOrder,
    columns: readonly BlockStatsColumn<T>[],
    columnsKey: unknown,
  ) => readonly BlockStatsTotals[];
  // 持っている区切りを捨てます(次の update はすべて数え直す)。
  reset: () => void;
};

// 区切りを数え直す前の値(数えた値の数・合計・最小・最大)。
const EMPTY_BLOCK = [0, 0, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];

// 長さを変えた写し(短くするときは前を残す)。
const resized = (source: Float64Array, length: number): Float64Array => {
  const next = new Float64Array(length);
  next.set(source.subarray(0, length));
  return next;
};

export const createBlockStatsTracker = <T>(): BlockStatsTracker<T> => {
  let lastRows: readonly T[] | null = null;
  let lastOrder: RowOrder | null = null;
  let lastColumnsKey: unknown;
  // order に入っている元の行の印(1 = 入っている)と、区切りごとの対象の行の数。
  let mask = new Uint8Array(0);
  let rowCounts: Float64Array = new Float64Array(0);
  let stats: Float64Array[] = [];
  let totals: readonly BlockStatsTotals[] = [];

  // 区切り 1 つを最初から数え直します。
  const recountBlock = (rows: readonly T[], columns: readonly BlockStatsColumn<T>[], block: number) => {
    const end = Math.min(rows.length, (block + 1) << BLOCK_SHIFT);
    const at = block * 4;
    for (const target of stats) {
      target.set(EMPTY_BLOCK, at);
    }
    let count = 0;
    for (let i = block << BLOCK_SHIFT; i < end; i += 1) {
      const row = rows[i];
      if (mask[i] === 0 || row === undefined) {
        continue;
      }
      count += 1;
      for (let c = 0; c < columns.length; c += 1) {
        const value = columns[c](row);
        if (value !== undefined) {
          const target = stats[c];
          target[at] += 1;
          target[at + 1] += value;
          target[at + 2] = Math.min(target[at + 2], value);
          target[at + 3] = Math.max(target[at + 3], value);
        }
      }
    }
    rowCounts[block] = count;
  };

  const update: BlockStatsTracker<T>['update'] = (rows, order, columns, columnsKey) => {
    const rowCount = rows.length;
    const blockCount = (rowCount + (1 << BLOCK_SHIFT) - 1) >> BLOCK_SHIFT;
    const previous = lastRows;
    const sameColumns = previous !== null && Object.is(columnsKey, lastColumnsKey) && stats.length === columns.length;
    if (sameColumns && rows === previous && order === lastOrder) {
      return totals;
    }
    const nextMask = new Uint8Array(rowCount);
    for (let i = 0; i < order.length; i += 1) {
      if (order[i] >= 0 && order[i] < rowCount) {
        nextMask[order[i]] = 1;
      }
    }
    let dirty: Uint8Array | null = null;
    if (sameColumns) {
      dirty = new Uint8Array(blockCount);
      const shared = Math.min(rowCount, previous.length);
      let changed = rowCount !== previous.length;
      for (let i = 0; i < shared; i += 1) {
        if (rows[i] !== previous[i] || nextMask[i] !== mask[i]) {
          dirty[i >> BLOCK_SHIFT] = 1;
          changed ||= rows[i] !== previous[i];
        }
      }
      // 長さが変わった: 短い方の最後の区切りから後ろはすべて数え直します(足した行・消した行)。
      if (rowCount !== previous.length) {
        dirty.fill(1, shared >> BLOCK_SHIFT);
      }
      // 違うオブジェクトが無い = 同じ配列で order だけが変わった、または行をその場で書き換えたかもしれないので、すべて数え直します。
      if (!changed) {
        dirty = null;
      }
    }
    mask = nextMask;
    if (dirty === null) {
      dirty = new Uint8Array(blockCount).fill(1);
      rowCounts = new Float64Array(blockCount);
      stats = columns.map(() => new Float64Array(blockCount * 4));
    } else {
      rowCounts = resized(rowCounts, blockCount);
      stats = stats.map((target) => resized(target, blockCount * 4));
    }
    for (let b = 0; b < blockCount; b += 1) {
      if (dirty[b] === 1) {
        recountBlock(rows, columns, b);
      }
    }
    let count = 0;
    for (const n of rowCounts) {
      count += n;
    }
    totals = stats.map((source) => {
      const result: BlockStatsTotals = {
        count,
        numericCount: 0,
        sum: 0,
        min: Number.POSITIVE_INFINITY,
        max: Number.NEGATIVE_INFINITY,
      };
      for (let at = 0; at < source.length; at += 4) {
        if (source[at] > 0) {
          result.numericCount += source[at];
          result.sum += source[at + 1];
          result.min = Math.min(result.min, source[at + 2]);
          result.max = Math.max(result.max, source[at + 3]);
        }
      }
      return result;
    });
    lastRows = rows;
    lastOrder = order;
    lastColumnsKey = columnsKey;
    return totals;
  };

  return {
    update,
    reset: () => {
      lastRows = null;
    },
  };
};