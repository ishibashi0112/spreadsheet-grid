// 追加(1.21.0 / 詳細フィルター): 詳細フィルターの要約の文です(チップ「詳細: …」・フィルターの管理の一覧・印刷の見出し)。
//   評価(logic/advancedFilter)とは別のファイルにしてあります(行パイプラインと serverSide の query が評価の側だけを読むので、
//   要約の文言と列フィルターの要約の部品を詳細フィルターの無い構成に入れないため)。
import type {
  GridAdvancedFilter,
  GridAdvancedFilterCondition,
  GridAdvancedFilterItem,
  GridColumn,
} from '../model/gridTypes.unbound';
import type { GridLocaleText } from '../model/gridTypes.core';
import { normalizeAdvancedFilter } from './advancedFilter';
import { isAdvancedFilterGroup } from './advancedFilterShape';
import { readColumnFilterSecond } from './columnFilterConditions';
import { createColumnFilterDescribeOptions, describeColumnFilterValue } from './filterSummary';
import { formatLocaleText, type FilterLocaleText } from './localeTextFilters';

// 要約の文言(列フィルターの要約の文言 + 詳細フィルターの機能の文言 = logic/localeTextFeatures の DEFAULT_ADVANCED_FILTER_LOCALE_TEXT)。
export type AdvancedFilterSummaryLocaleText = FilterLocaleText &
  Readonly<Pick<GridLocaleText, 'advancedFilterCondition' | 'advancedFilterNot' | 'conditionNotContains'>>;

// 1 つの条件の文(列の名前は呼び出し側)。not の「含む」は「含まない」、「等しい」は「等しくない」、選んだ値は「を除外」。
export const describeAdvancedFilterConditionValue = <T extends object,>(
  condition: GridAdvancedFilterCondition,
  column: GridColumn<T> | undefined,
  texts: AdvancedFilterSummaryLocaleText,
): string => {
  const options = column ? createColumnFilterDescribeOptions(column, texts) : { texts };
  const value = condition.filter;
  if (condition.not !== true) {
    return describeColumnFilterValue(value, options);
  }
  if ((value.kind === 'text' || value.kind === 'date') && readColumnFilterSecond(value) === null) {
    const mode = value.mode ?? 'contains';
    if (mode === 'contains') {
      return formatLocaleText(texts.conditionNotContains, { value: value.value.trim() });
    }
    if (mode === 'equals') {
      return formatLocaleText(texts.conditionNotEquals, { value: `"${value.value.trim()}"` });
    }
  }
  // 候補つきの文字の列(textSet)の「を含まない」「等しくない」も同じ文に(AF6-03。「を含む ではない」にしない)。
  if (value.kind === 'textSet' && value.set === null && value.condition !== null && readColumnFilterSecond(value) === null) {
    const condition = value.condition;
    if (condition.mode === 'contains') {
      return formatLocaleText(texts.conditionNotContains, { value: condition.value.trim() });
    }
    if (condition.mode === 'equals') {
      return formatLocaleText(texts.conditionNotEquals, { value: `"${condition.value.trim()}"` });
    }
  }
  if (value.kind === 'set') {
    return describeColumnFilterValue(
      { kind: 'set', mode: (value.mode ?? 'include') === 'include' ? 'exclude' : 'include', values: value.values },
      options,
    );
  }
  return formatLocaleText(texts.advancedFilterNot, { condition: describeColumnFilterValue(value, options) });
};

// 詳細フィルターの要約の文(「金額: 1,000,000 以上 かつ (地域: "東京", "大阪" または 担当: "佐藤" を含む)」)。効く条件が無ければ ''。
//   columns は列の名前と書き方(無い列の条件は出さない)。titles を渡すとその列の名前を使います(列のグループで同じ名前の
//   列にグループの道筋を付けた名前。列フィルターのチップと同じ)。
export const describeAdvancedFilter = <T extends object,>(
  filter: GridAdvancedFilter | null | undefined,
  columns: readonly GridColumn<T>[],
  texts: AdvancedFilterSummaryLocaleText,
  titles?: ReadonlyMap<string, string> | null,
): string => {
  const normalized = normalizeAdvancedFilter(filter, (key) => columns.some((column) => column.key === key));
  if (!normalized) {
    return '';
  }
  const columnsByKey = new Map<string, GridColumn<T>>();
  for (const column of columns) {
    columnsByKey.set(column.key, column);
  }
  const describeItem = (item: GridAdvancedFilterItem, nested: boolean): string => {
    if (isAdvancedFilterGroup(item)) {
      const parts = item.items.map((child) => describeItem(child, true));
      const joined = parts.reduce((first, second) =>
        formatLocaleText(item.join === 'or' ? texts.conditionOr : texts.conditionAnd, { first, second }),
      );
      return nested && parts.length > 1 ? formatLocaleText(texts.conditionGrouped, { condition: joined }) : joined;
    }
    const column = columnsByKey.get(item.columnKey);
    return formatLocaleText(texts.advancedFilterCondition, {
      column: titles?.get(item.columnKey) ?? column?.title ?? item.columnKey,
      condition: describeAdvancedFilterConditionValue(item, column, texts),
    });
  };
  return describeItem(normalized, false);
};