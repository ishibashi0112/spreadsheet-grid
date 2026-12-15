// 追加(1.21.0 / 詳細フィルター): 組み立ての画面の「選ぶ」条件(set / select の列の「のどれか」「のどれでもない」)の候補です。
//   列の filterOptions があればそれ、無ければ行の値から集めます(列フィルターの候補と同じ集め方 = logic/selectOptions。
//   大きな表は最初の ADVANCED_FILTER_CHOICE_SCAN_ROWS 行だけ)。候補は ADVANCED_FILTER_CHOICE_LIMIT までで、多いときは truncated。
//   getFilterOptions(利用側から非同期に候補を出す)は使いません(serverSide の表は列の filterOptions を書く)。
import type { GridColumn } from '../model/gridTypes.unbound';
import type { GridLocaleText } from '../model/gridTypes.core';
import { collectSelectOptions, type SelectOptionEntry } from './selectOptions';
import { resolveMultiSelectFilterOptions } from './multiSelect';
import { formatLocaleText } from './localeText';

export const ADVANCED_FILTER_CHOICE_LIMIT = 100;
export const ADVANCED_FILTER_CHOICE_SCAN_ROWS = 50_000;

export type AdvancedFilterChoices = {
  options: readonly SelectOptionEntry[];
  // 候補が ADVANCED_FILTER_CHOICE_LIMIT を超えて、先頭だけにした。
  truncated: boolean;
  // 行の値から集めた(列の filterOptions が無い)。
  fromRows: boolean;
  // 行の一部(先頭のこの数の行)だけから集めた(すべての行を見たとき・filterOptions のときは null)。
  partialRows: number | null;
};

export const EMPTY_ADVANCED_FILTER_CHOICES: AdvancedFilterChoices = {
  options: [],
  truncated: false,
  fromRows: false,
  partialRows: null,
};

export const collectAdvancedFilterChoices = <T extends object,>(
  column: GridColumn<T>,
  rowCount: number,
  getRawValueAt: (index: number) => unknown,
): AdvancedFilterChoices => {
  const explicit = column.filterOptions;
  if (explicit && explicit.length > 0) {
    return {
      options: explicit.length > ADVANCED_FILTER_CHOICE_LIMIT ? explicit.slice(0, ADVANCED_FILTER_CHOICE_LIMIT) : explicit,
      truncated: explicit.length > ADVANCED_FILTER_CHOICE_LIMIT,
      fromRows: false,
      partialRows: null,
    };
  }
  const scanned = Math.min(rowCount, ADVANCED_FILTER_CHOICE_SCAN_ROWS);
  const options = collectSelectOptions(scanned, getRawValueAt, false, resolveMultiSelectFilterOptions(column));
  return {
    options: options.length > ADVANCED_FILTER_CHOICE_LIMIT ? options.slice(0, ADVANCED_FILTER_CHOICE_LIMIT) : options,
    truncated: options.length > ADVANCED_FILTER_CHOICE_LIMIT,
    fromRows: true,
    partialRows: scanned < rowCount ? scanned : null,
  };
};

type ChoicesNoteText = Readonly<
  Pick<
    GridLocaleText,
    'advancedFilterChoicesTruncated' | 'advancedFilterChoicesPartial' | 'advancedFilterChoicesEmpty' | 'filterNoOptionsSource'
  >
>;

// 候補の下の文(React 版・Solid 版で同じ)。
//   empty: 候補が無いときの文(serverSide で列の filterOptions が無いときは列フィルターの画面と同じ理由の文 = AF4-09)。
//   note: 候補を先頭だけにした(AF3-06: 候補の数で切ったときと、先頭の行だけから集めたときで文を分ける)。
export const describeAdvancedFilterChoicesNote = (
  choices: AdvancedFilterChoices,
  texts: ChoicesNoteText,
  serverSide: boolean,
): { empty: string; note: string | null } => ({
  empty: serverSide && choices.fromRows ? texts.filterNoOptionsSource : texts.advancedFilterChoicesEmpty,
  note: choices.truncated
    ? formatLocaleText(texts.advancedFilterChoicesTruncated, { count: choices.options.length })
    : choices.partialRows !== null
      ? formatLocaleText(texts.advancedFilterChoicesPartial, { rows: choices.partialRows.toLocaleString('en-US') })
      : null,
});