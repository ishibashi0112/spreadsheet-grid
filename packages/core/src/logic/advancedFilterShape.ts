// 追加(1.21.0 / 詳細フィルター): 詳細フィルターの木の形だけを扱う小さな部品です(たどる・数える・条件を選んで残す)。
//   列フィルターの評価(logic/filtering)を読まないので、状態の保存と復元(logic/gridState)からも使えます。
import type {
  ColumnFilterJoin,
  GridAdvancedFilter,
  GridAdvancedFilterCondition,
  GridAdvancedFilterGroup,
  GridAdvancedFilterItem,
} from '../model/gridTypes.unbound';

// まとまりか(items を持つ)。
export const isAdvancedFilterGroup = (item: GridAdvancedFilterItem): item is GridAdvancedFilterGroup =>
  Array.isArray((item as GridAdvancedFilterGroup).items);

// 条件を深さ優先で順にたどります(depth は一番外のまとまりの中の条件が 0)。
export const forEachAdvancedFilterCondition = (
  filter: GridAdvancedFilterGroup,
  visit: (condition: GridAdvancedFilterCondition, depth: number) => void,
  depth = 0,
): void => {
  for (const item of filter.items) {
    if (isAdvancedFilterGroup(item)) {
      forEachAdvancedFilterCondition(item, visit, depth + 1);
    } else {
      visit(item, depth);
    }
  }
};

// 条件の数(まとまりは数えない)。
export const countAdvancedFilterConditions = (filter: GridAdvancedFilter | null | undefined): number => {
  if (!filter) {
    return 0;
  }
  let count = 0;
  forEachAdvancedFilterCondition(filter, () => {
    count += 1;
  });
  return count;
};

// 条件を選んで残します(keep が false の条件と、残る条件の無いまとまりを落とす。何も残らなければ null)。何も落とさなければ
//   同じ参照を返します。
export const pruneAdvancedFilter = (
  filter: GridAdvancedFilterGroup,
  keep: (condition: GridAdvancedFilterCondition) => boolean,
): GridAdvancedFilterGroup | null => {
  let changed = false;
  const items: GridAdvancedFilterItem[] = [];
  for (const item of filter.items) {
    if (isAdvancedFilterGroup(item)) {
      const next = pruneAdvancedFilter(item, keep);
      if (next !== item) {
        changed = true;
      }
      if (next !== null) {
        items.push(next);
      }
    } else if (keep(item)) {
      items.push(item);
    } else {
      changed = true;
    }
  }
  if (items.length === 0) {
    return null;
  }
  const join: ColumnFilterJoin = filter.join === 'or' ? 'or' : 'and';
  if (!changed && join === filter.join) {
    return filter;
  }
  return { join, items };
};

// 詳細フィルターの条件が使う列のキー(重なりなし・見つけた順)。
export const listAdvancedFilterColumnKeys = (filter: GridAdvancedFilter | null | undefined): string[] => {
  const keys: string[] = [];
  if (filter) {
    forEachAdvancedFilterCondition(filter, (condition) => {
      if (!keys.includes(condition.columnKey)) {
        keys.push(condition.columnKey);
      }
    });
  }
  return keys;
};