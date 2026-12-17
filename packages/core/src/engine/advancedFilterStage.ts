// 追加(1.21.0 / 詳細フィルター): 行パイプラインの詳細フィルターの段です(機能の部品 advancedFilter が作る。列フィルターの段
//   engine/columnFilterStage の後に掛ける = 列フィルター・全体の検索と「かつ」)。
//   入力がすべて前と同じ参照なら前の結果を返し、絞り直した結果の中身が前と同じなら前の参照を返します(1 セルの編集で rows が
//   変わっても並びが変わらなければ、下流が「並びは不変」と分かる。列フィルターの段の監査 B-10 と同じ)。
import type { GridAdvancedFilter, GridColumn } from '../model/gridTypes.unbound';
import type { RowOrder } from '../logic/filtering';
import { filterOrderByAdvancedFilter } from '../logic/advancedFilter';
import { isSameOrder } from '../logic/labelRowLookup';

// rows: 元の行 / order: 列フィルター済みの order / columns: 評価する列(非表示の列も含める)/ advancedFilter: 詳細フィルター
//   (無ければ null)/ relativeDateKey: 相対日付のプリセットの範囲のキー(変わったら評価し直す)。
export type AdvancedFilterStage<T extends object> = (
  rows: T[],
  order: RowOrder,
  columns: GridColumn<T>[],
  advancedFilter: GridAdvancedFilter | null | undefined,
  relativeDateKey: string,
) => RowOrder;

export const createAdvancedFilterStage = <T extends object,>(): AdvancedFilterStage<T> => {
  let cache: {
    rows: T[];
    order: RowOrder;
    columns: GridColumn<T>[];
    advancedFilter: GridAdvancedFilter;
    relativeDateKey: string;
    result: RowOrder;
  } | null = null;
  return (rows, order, columns, advancedFilter, relativeDateKey) => {
    if (!advancedFilter) {
      cache = null;
      return order;
    }
    const cached = cache;
    if (
      cached !== null &&
      cached.rows === rows &&
      cached.order === order &&
      cached.columns === columns &&
      cached.advancedFilter === advancedFilter &&
      cached.relativeDateKey === relativeDateKey
    ) {
      return cached.result;
    }
    let result = filterOrderByAdvancedFilter(rows, order, columns, advancedFilter);
    if (cached !== null && result !== cached.result && result !== order && isSameOrder(result, cached.result)) {
      result = cached.result;
    }
    cache = { rows, order, columns, advancedFilter, relativeDateKey, result };
    return result;
  };
};