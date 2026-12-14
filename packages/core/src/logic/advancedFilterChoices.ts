// 追加(1.21.0 / 詳細フィルター): 組み立ての画面の「選ぶ」条件(set / select の列の「のどれか」「のどれでもない」)の候補です。
//   列の filterOptions があればそれ、無ければ行の値から集めます(列フィルターの候補と同じ集め方 = logic/selectOptions。
//   大きな表は最初の ADVANCED_FILTER_CHOICE_SCAN_ROWS 行だけ)。候補は ADVANCED_FILTER_CHOICE_LIMIT までで、多いときは truncated。
//   getFilterOptions(利用側から非同期に候補を出す)は使いません(serverSide の表は列の filterOptions を書く)。
import type { GridColumn } from '../model/gridTypes.unbound';
import { collectSelectOptions, type SelectOptionEntry } from './selectOptions';
import { resolveMultiSelectFilterOptions } from './multiSelect';

export const ADVANCED_FILTER_CHOICE_LIMIT = 100;
export const ADVANCED_FILTER_CHOICE_SCAN_ROWS = 50_000;

export type AdvancedFilterChoices = {
  options: readonly SelectOptionEntry[];
  // 候補を打ち切った(候補が多い・行の一部だけから集めた)。
  truncated: boolean;
};

export const collectAdvancedFilterChoices = <T,>(
  column: GridColumn<T>,
  rowCount: number,
  getRawValueAt: (index: number) => unknown,
): AdvancedFilterChoices => {
  const explicit = column.filterOptions;
  if (explicit && explicit.length > 0) {
    return {
      options: explicit.length > ADVANCED_FILTER_CHOICE_LIMIT ? explicit.slice(0, ADVANCED_FILTER_CHOICE_LIMIT) : explicit,
      truncated: explicit.length > ADVANCED_FILTER_CHOICE_LIMIT,
    };
  }
  const scanned = Math.min(rowCount, ADVANCED_FILTER_CHOICE_SCAN_ROWS);
  const options = collectSelectOptions(scanned, getRawValueAt, false, resolveMultiSelectFilterOptions(column));
  return {
    options: options.length > ADVANCED_FILTER_CHOICE_LIMIT ? options.slice(0, ADVANCED_FILTER_CHOICE_LIMIT) : options,
    truncated: options.length > ADVANCED_FILTER_CHOICE_LIMIT || scanned < rowCount,
  };
};