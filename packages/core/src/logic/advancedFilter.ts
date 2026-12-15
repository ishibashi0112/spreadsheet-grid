// 追加(1.21.0 / 詳細フィルター): 詳細フィルター(条件とまとまりの木)の正規化・評価・要約です(React 非依存)。
//   - 条件の中身は列フィルターと同じ記述子で、評価も列フィルターと同じ述語(logic/filtering の compileSingleColumnFilter)を
//     使い、not で裏返します。まとまりは 'and' ならすべて、'or' ならいずれか。何段でも評価します。
//   - 効いていない条件(値の無い条件・無い列の条件)と、効く条件の無いまとまりは「無いもの」として扱います(まとまりの中で
//     すべてが無ければ、そのまとまりも無い)。全体に効く条件が無ければ詳細フィルターは無い(null)。
//   - 列フィルター・全体の検索とは「かつ」で重なります(行パイプラインが列フィルターの段の後にこの絞り込みを掛ける)。
import type {
  ColumnFilterValue,
  GridAdvancedFilter,
  GridAdvancedFilterCondition,
  GridAdvancedFilterItem,
  GridColumn,
} from '../model/gridTypes.unbound';
import {
  compileSingleColumnFilter,
  isActiveColumnFilterValue,
  type CompiledColumnFilterPredicate,
  type RowOrder,
} from './filtering';
import { forEachAdvancedFilterCondition, isAdvancedFilterGroup, pruneAdvancedFilter } from './advancedFilterShape';

// 1 つの条件が効くか(記述子が効いていて、列が分かる = isKnownColumn が無いか true)。
const isEffectiveCondition = (
  condition: GridAdvancedFilterCondition,
  isKnownColumn: ((columnKey: string) => boolean) | undefined,
): boolean =>
  typeof condition.columnKey === 'string' &&
  isActiveColumnFilterValue(condition.filter) &&
  (isKnownColumn === undefined || isKnownColumn(condition.columnKey));

// 詳細フィルターを正規化します(効かない条件・無い列の条件・空のまとまりを落とす。何も残らなければ null)。
//   isKnownColumn を渡すと、その列の条件だけを残します(列を消したとき・applyState で今の列に無い列を捨てるとき)。
export const normalizeAdvancedFilter = (
  filter: GridAdvancedFilter | null | undefined,
  isKnownColumn?: (columnKey: string) => boolean,
): GridAdvancedFilter | null => {
  if (!filter || !Array.isArray(filter.items)) {
    return null;
  }
  return pruneAdvancedFilter(filter, (condition) => isEffectiveCondition(condition, isKnownColumn));
};

// ── 評価 ──────────────────────────────────────

// 日付の条件があるか(評価のときだけ今の時刻を読む = 描画中に new Date() を読まない。列フィルターの AP-06 と同じ)。
const usesDateCondition = (filter: GridAdvancedFilter): boolean => {
  let found = false;
  forEachAdvancedFilterCondition(filter, (condition) => {
    if (condition.filter?.kind === 'dateSet' && condition.filter.condition) {
      found = true;
    }
  });
  return found;
};

const compileItem = <T extends object,>(
  item: GridAdvancedFilterItem,
  columnsByKey: ReadonlyMap<string, GridColumn<T>>,
  now: Date | undefined,
): CompiledColumnFilterPredicate<T> | null => {
  if (isAdvancedFilterGroup(item)) {
    const predicates: CompiledColumnFilterPredicate<T>[] = [];
    for (const child of item.items) {
      const predicate = compileItem(child, columnsByKey, now);
      if (predicate) {
        predicates.push(predicate);
      }
    }
    if (predicates.length === 0) {
      return null;
    }
    if (predicates.length === 1) {
      return predicates[0];
    }
    const count = predicates.length;
    return item.join === 'or'
      ? (row, sourceIndex) => {
          for (let index = 0; index < count; index += 1) {
            if (predicates[index](row, sourceIndex)) {
              return true;
            }
          }
          return false;
        }
      : (row, sourceIndex) => {
          for (let index = 0; index < count; index += 1) {
            if (!predicates[index](row, sourceIndex)) {
              return false;
            }
          }
          return true;
        };
  }
  const column = columnsByKey.get(item.columnKey);
  if (!column) {
    return null;
  }
  const predicate = compileSingleColumnFilter(column, item.filter as ColumnFilterValue | undefined, undefined, now);
  if (!predicate) {
    return null;
  }
  return item.not === true ? (row, sourceIndex) => !predicate(row, sourceIndex) : predicate;
};

// 詳細フィルターを 1 行の述語にします(効く条件が無ければ null)。columns は評価する列(非表示の列も含める)。
export const compileAdvancedFilter = <T extends object,>(
  filter: GridAdvancedFilter | null | undefined,
  columns: readonly GridColumn<T>[],
  now?: Date,
): CompiledColumnFilterPredicate<T> | null => {
  if (!filter || !Array.isArray(filter.items) || filter.items.length === 0) {
    return null;
  }
  const columnsByKey = new Map<string, GridColumn<T>>();
  for (const column of columns) {
    columnsByKey.set(column.key, column);
  }
  const resolvedNow = now ?? (usesDateCondition(filter) ? new Date() : undefined);
  return compileItem(filter, columnsByKey, resolvedNow);
};

// 詳細フィルターで order を絞ります(全部の行が通れば同じ参照を返す)。
export const filterOrderByAdvancedFilter = <T extends object,>(
  rows: readonly T[],
  order: RowOrder,
  columns: readonly GridColumn<T>[],
  filter: GridAdvancedFilter | null | undefined,
  now?: Date,
): RowOrder => {
  const predicate = compileAdvancedFilter(filter, columns, now);
  if (!predicate) {
    return order;
  }
  const length = order.length;
  const result = new Int32Array(length);
  let count = 0;
  for (let position = 0; position < length; position += 1) {
    const sourceIndex = order[position];
    if (predicate(rows[sourceIndex] as T, sourceIndex)) {
      result[count] = sourceIndex;
      count += 1;
    }
  }
  return count === length ? order : result.slice(0, count);
};