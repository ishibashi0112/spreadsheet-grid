// 追加(2.2.0 / エージェントの道具を広げる): エージェントの道具が詳細フィルターを読む・書く形です(get_view の
//   view.advancedFilter と set_advanced_filter の入力)。
//   - 形は詳細フィルターの組み立ての画面と同じ「列・条件の種類・値」の 1 行と、1 段のまとまり。条件の種類の名前も画面と同じ
//     (contains / notContains / greaterThanOrEqual / anyOf ...)で、記述子は画面と同じ作り方(logic/advancedFilterDraft)です。
//   - 画面の 1 行で表せない条件(アプリが applyState で入れた 2 つ目の条件つきの条件など)は { fixed: true, item } で見せ、
//     道具からは変えません(そのときは詳細フィルターを外すことだけができる = 道具の側で断る)。
//   - 書くときはすべての条件を検査し、1 つでも使えなければ何も変えずに理由を返します(AI が直して呼び直す)。
import type {
  ColumnFilterJoin,
  ColumnFilterUiType,
  GridAdvancedFilter,
  GridAdvancedFilterItem,
} from '../model/gridTypes.unbound';
import {
  ADVANCED_FILTER_OPERATORS,
  advancedFilterOperatorArity,
  buildAdvancedFilterItemFromDraft,
  draftFromAdvancedFilter,
  isAdvancedFilterDraftValueUnreadable,
  resolveAdvancedFilterValueKind,
  type AdvancedFilterDraftCondition,
  type AdvancedFilterDraftItem,
  type AdvancedFilterOperator,
  type AdvancedFilterTypeResolver,
} from './advancedFilterDraft';
import { forEachAdvancedFilterCondition } from './advancedFilterShape';
import { toDateKey } from './filtering';
import { TEXT_LIMIT, matchOption, toRawText, type AskColumn } from './gridAsk';
import { cloneAdvancedFilter } from './gridState';
import type { FilterLocaleText } from './localeTextFilters';

/** 道具が読み書きする詳細フィルターの 1 つの条件。 */
export type GridAgentAdvancedCondition = {
  column: string;
  op: AdvancedFilterOperator;
  value: string | null;
  to: string | null;
  values: string[] | null;
};

/** 道具からは変えない条件(画面の 1 行で表せない条件)。 */
export type GridAgentAdvancedFixed = { fixed: true; item: GridAdvancedFilterItem };

/** 道具が読み書きする詳細フィルター(まとまりは 1 段)。 */
export type GridAgentAdvancedFilter = {
  join: ColumnFilterJoin;
  items: (
    | GridAgentAdvancedCondition
    | GridAgentAdvancedFixed
    | { join: ColumnFilterJoin; items: (GridAgentAdvancedCondition | GridAgentAdvancedFixed)[] }
  )[];
};

const ALL_ADVANCED_OPS: readonly AdvancedFilterOperator[] = [
  ...new Set(Object.values(ADVANCED_FILTER_OPERATORS).flat()),
];

// 1 回で書ける条件の数の上限です(画面で作れる数より十分に多く、答えで状態を膨らませない)。
const CONDITION_LIMIT = 50;
const VALUES_LIMIT = 1000;
const VALUE_TEXT_LIMIT = 1000;

/**
 * 列のフィルターの種類を引く口です。'auto' の列は、今の詳細フィルターにその列の条件があればその記述子の種類(画面は行から
 * 決めた種類で作るので、道具も同じ種類で読む)、無ければ列フィルターと同じ決め方(gridAsk の resolveFilterType)です。
 */
export const createAgentAdvancedFilterTypeResolver = <T extends object,>(
  columns: readonly AskColumn<T>[],
  current: GridAdvancedFilter | null | undefined,
): AdvancedFilterTypeResolver => {
  const byKey = new Map(columns.map((column) => [column.key, column]));
  const kinds = new Map<string, ColumnFilterUiType>();
  if (current) {
    forEachAdvancedFilterCondition(current, (condition) => {
      const kind = condition.filter.kind;
      if (!kinds.has(condition.columnKey) && kind !== 'custom' && kind !== 'select') {
        kinds.set(condition.columnKey, kind);
      }
    });
  }
  return (key) => {
    const column = byKey.get(key);
    if (!column || column.filterType === null) {
      return null;
    }
    if (column.column.filterType === 'auto') {
      const kind = kinds.get(key);
      if (kind === 'text' || kind === 'textSet' || kind === 'numberSet' || kind === 'dateSet') {
        return kind;
      }
    }
    return column.filterType;
  };
};

const toAgentCondition = (draft: AdvancedFilterDraftCondition): GridAgentAdvancedCondition | GridAgentAdvancedFixed => {
  if (draft.fixed !== undefined) {
    return { fixed: true, item: cloneAdvancedFilter({ join: 'and', items: [draft.fixed] }).items[0] as GridAdvancedFilterItem };
  }
  const arity = advancedFilterOperatorArity(draft.operator);
  return {
    column: draft.columnKey,
    op: draft.operator,
    value: arity === 1 || arity === 2 ? draft.value : null,
    to: arity === 2 ? draft.valueTo : null,
    values: arity === 'choice' ? [...draft.values] : null,
  };
};

/** 詳細フィルターを道具の形で書きます(無ければ null)。 */
export const describeAgentAdvancedFilter = (
  filter: GridAdvancedFilter | null | undefined,
  resolveFilterType: AdvancedFilterTypeResolver,
): GridAgentAdvancedFilter | null => {
  if (!filter) {
    return null;
  }
  const draft = draftFromAdvancedFilter(filter, resolveFilterType);
  return {
    join: draft.join,
    items: draft.items.map((item: AdvancedFilterDraftItem) =>
      item.type === 'condition' ? toAgentCondition(item) : { join: item.join, items: item.items.map(toAgentCondition) },
    ),
  };
};

/** 道具から変えない条件(画面の 1 行で表せない条件)があるか。 */
export const hasFixedAdvancedFilterItems = (
  filter: GridAdvancedFilter | null | undefined,
  resolveFilterType: AdvancedFilterTypeResolver,
): boolean => {
  if (!filter) {
    return false;
  }
  return draftFromAdvancedFilter(filter, resolveFilterType).items.some((item) =>
    item.type === 'condition' ? item.fixed !== undefined : item.items.some((child) => child.fixed !== undefined),
  );
};

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

const readJoin = (raw: unknown): ColumnFilterJoin | null => {
  const text = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  return text === 'and' || text === 'or' ? text : null;
};

type ReadContext<T extends object> = {
  byKey: Map<string, AskColumn<T>>;
  resolveFilterType: AdvancedFilterTypeResolver;
  texts: FilterLocaleText | undefined;
  errors: string[];
  count: number;
};

// 1 つの条件を読みます(使えなければ errors に理由を足して null)。
const readCondition = <T extends object,>(
  raw: Record<string, unknown>,
  where: string,
  context: ReadContext<T>,
): GridAdvancedFilterItem | null => {
  const key = typeof raw.column === 'string' ? raw.column.trim() : '';
  const column = context.byKey.get(key);
  const filterType = column ? context.resolveFilterType(key) : null;
  if (!column || filterType === null) {
    context.errors.push(`${where}: there is no column ${JSON.stringify(raw.column)} you can filter.`);
    return null;
  }
  const label = `${where} (column ${JSON.stringify(key)})`;
  const kind = resolveAdvancedFilterValueKind(filterType);
  const ops = kind === null ? [] : ADVANCED_FILTER_OPERATORS[kind];
  const op = typeof raw.op === 'string' ? (raw.op.trim() as AdvancedFilterOperator) : null;
  if (op === null || !ops.includes(op)) {
    context.errors.push(`${label}: op ${JSON.stringify(raw.op)} can't be used here. Use one of: ${ops.join(', ')}.`);
    return null;
  }
  const arity = advancedFilterOperatorArity(op);
  const draft: AdvancedFilterDraftCondition = {
    id: 'agent',
    type: 'condition',
    columnKey: key,
    operator: op,
    value: '',
    valueTo: '',
    values: [],
  };
  const readValue = (field: 'value' | 'to'): string | null => {
    const text = toRawText(raw[field]).trim();
    if (text === '') {
      context.errors.push(`${label}: "${field}" is empty.`);
      return null;
    }
    if (text.length > TEXT_LIMIT) {
      context.errors.push(`${label}: "${field}" is longer than ${TEXT_LIMIT} characters.`);
      return null;
    }
    if (kind === 'date') {
      const date = toDateKey(text);
      if (date === null) {
        context.errors.push(`${label}: "${field}" is not a date (write YYYY-MM-DD).`);
      }
      return date;
    }
    if (isAdvancedFilterDraftValueUnreadable(kind, text)) {
      context.errors.push(`${label}: "${field}" is not a number.`);
      return null;
    }
    return text;
  };
  if (arity === 1 || arity === 2) {
    const value = readValue('value');
    const to = arity === 2 ? readValue('to') : '';
    if (value === null || to === null) {
      return null;
    }
    draft.value = value;
    draft.valueTo = to;
  } else if (arity === 'choice') {
    if (!Array.isArray(raw.values) || raw.values.length === 0) {
      context.errors.push(`${label}: "values" needs at least one value.`);
      return null;
    }
    if (raw.values.length > VALUES_LIMIT) {
      context.errors.push(`${label}: "values" has more than ${VALUES_LIMIT} values.`);
      return null;
    }
    const picked: string[] = [];
    const unknown: string[] = [];
    for (const item of raw.values) {
      const text = toRawText(item);
      const value = column.options ? matchOption(column.options, text) : text.trim();
      if (value === null || value === '' || value.length > VALUE_TEXT_LIMIT) {
        unknown.push(text);
      } else if (!picked.includes(value)) {
        picked.push(value);
      }
    }
    if (unknown.length > 0) {
      context.errors.push(
        `${label}: ${unknown.slice(0, 5).map((text) => JSON.stringify(text)).join(', ')} ${unknown.length > 5 ? `and ${unknown.length - 5} more are` : unknown.length === 1 ? 'is' : 'are'} not among the column's values.`,
      );
      return null;
    }
    draft.values = picked;
  }
  const built = buildAdvancedFilterItemFromDraft(draft, context.resolveFilterType, context.texts);
  if (built === null) {
    context.errors.push(`${label}: the condition could not be made.`);
  }
  return built;
};

const readItems = <T extends object,>(
  rawItems: unknown,
  where: string,
  depth: number,
  context: ReadContext<T>,
): GridAdvancedFilterItem[] | null => {
  if (!Array.isArray(rawItems)) {
    context.errors.push(`${where}: "items" must be a list.`);
    return null;
  }
  const items: GridAdvancedFilterItem[] = [];
  rawItems.forEach((rawItem, index) => {
    const at = `${where}.items[${index}]`;
    const item = asRecord(rawItem);
    if (!item) {
      context.errors.push(`${at}: must be a condition or a group.`);
      return;
    }
    if (Array.isArray(item.items) || (item.column === undefined && item.join !== undefined)) {
      if (depth > 0) {
        context.errors.push(`${at}: a group cannot be inside a group (groups are one level deep).`);
        return;
      }
      const join = readJoin(item.join);
      if (join === null) {
        context.errors.push(`${at}: "join" must be "and" or "or".`);
        return;
      }
      const children = readItems(item.items, at, depth + 1, context);
      if (children === null) {
        return;
      }
      if (children.length === 0) {
        context.errors.push(`${at}: a group needs at least one condition.`);
        return;
      }
      items.push({ join, items: children });
      return;
    }
    context.count += 1;
    if (context.count > CONDITION_LIMIT) {
      if (context.count === CONDITION_LIMIT + 1) {
        context.errors.push(`The advanced filter can have up to ${CONDITION_LIMIT} conditions.`);
      }
      return;
    }
    const condition = readCondition(item, at, context);
    if (condition !== null) {
      items.push(condition);
    }
  });
  return items;
};

/**
 * set_advanced_filter の入力の filter を読みます。null か空の items は「詳細フィルターを外す」(value: null)。1 つでも
 * 使えない条件があれば errors(何も変えない)。columns は AI に見せる列(gridAsk の resolveAskColumns)。
 */
export const readAgentAdvancedFilter = <T extends object,>(
  raw: unknown,
  columns: readonly AskColumn<T>[],
  resolveFilterType: AdvancedFilterTypeResolver,
  texts?: FilterLocaleText,
): { ok: true; value: GridAdvancedFilter | null } | { ok: false; errors: string[] } => {
  if (raw === null || raw === undefined) {
    return { ok: true, value: null };
  }
  const source = asRecord(raw);
  if (!source) {
    return { ok: false, errors: ['"filter" must be an object ({join, items}) or null.'] };
  }
  const join = readJoin(source.join);
  const context: ReadContext<T> = {
    byKey: new Map(columns.map((column) => [column.key, column])),
    resolveFilterType,
    texts,
    errors: join === null ? ['filter: "join" must be "and" or "or".'] : [],
    count: 0,
  };
  const items = readItems(source.items, 'filter', 0, context);
  if (context.errors.length > 0 || items === null || join === null) {
    return { ok: false, errors: context.errors.slice(0, 20) };
  }
  return { ok: true, value: items.length === 0 ? null : { join, items } };
};

const nullableString = { anyOf: [{ type: 'string' }, { type: 'null' }] };
const joinSchema = { type: 'string', enum: ['and', 'or'] };

const objectOf = (properties: Record<string, unknown>): Record<string, unknown> => ({
  type: 'object',
  additionalProperties: false,
  required: Object.keys(properties),
  properties,
});

/** set_advanced_filter の入力の JSON Schema(列の key は見せる列)。 */
export const buildAgentAdvancedFilterSchema = (columnKeys: readonly string[]): Record<string, unknown> => {
  const condition = objectOf({
    column: columnKeys.length > 0 && columnKeys.length <= 100 ? { type: 'string', enum: [...columnKeys] } : { type: 'string' },
    op: { type: 'string', enum: [...ALL_ADVANCED_OPS] },
    value: nullableString,
    to: nullableString,
    values: { anyOf: [{ type: 'array', items: { type: 'string' } }, { type: 'null' }] },
  });
  const group = objectOf({ join: joinSchema, items: { type: 'array', items: condition } });
  return objectOf({
    filter: {
      anyOf: [objectOf({ join: joinSchema, items: { type: 'array', items: { anyOf: [condition, group] } } }), { type: 'null' }],
    },
  });
};

// 変更(2.2.0 の別視点のレビュー R1-12): get_view は頭つきの名前で書くので、道具の名前を受け取ります。
/** set_advanced_filter の説明の決まり(`getView` は頭つきの get_view の名前)。 */
export const gridAgentAdvancedFilterRules = (getView: string): readonly string[] => [
  '- "filter" is the whole advanced filter after the change (repeat the conditions you keep), or null to remove it. It is {join, items}: join "and" means every item must match, "or" means any item matches. An item is a condition or a group {join, items} of conditions (groups are one level deep).',
  `- A condition is {column, op, value, to, values}. The ops depend on the column's type in ${getView}: text columns (also "date written as text"): contains, notContains, equals, notEquals, startsWith, endsWith, blank, notBlank. number columns: greaterThanOrEqual, lessThanOrEqual, greaterThan, lessThan, equals, notEquals, between, blank, notBlank. date columns: onOrAfter, onOrBefore, equals, notEquals, between, blank, notBlank (dates as YYYY-MM-DD). choice columns: anyOf, noneOf (values from the column's listed values).`,
  '- "between" uses value (from) and to; both ends are included. anyOf and noneOf use values. blank and notBlank use none of them. Other ops use value. Unused fields are null.',
  '- The advanced filter applies together with the column filters and the search (a row must match all of them).',
];