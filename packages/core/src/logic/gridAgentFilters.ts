// 追加(2.2.0 / エージェントの道具を広げる): エージェントの道具の set_view / get_view が扱う列の条件を広げます(GridAskBar の
//   ことばで絞り込みは今までどおり。gridAsk の差し込み口 GridAskExtension に渡します)。
//   - 文字の列(text / date)で「等しい・で始まる・で終わる・空白・空白でない」も使えます(今までは「含む」だけ)。
//   - 2 つ目の条件: 条件に join('and' / 'or')を書くと、その列の 1 つ目の条件へ 2 つ目としてつなぎます(列に置ける条件の数が
//     2 のとき = 列の filterConditions かグリッドの filterConditions が 2)。1 つ目は同じ答えで書いたもの、refine なら今の条件。
//   - 列の条件を書くと、その列の条件は書いたものに置き換わります(2 つ目を残すときは両方を書く)。複合の列(条件 + 選んだ値)の
//     選んだ値は今までどおり残ります。
//   - 2 つ目の条件のある列・「含む」以外の文字の条件のある列も、見せて変えられる列です(GridAskBar では変えない列)。
import type {
  ColumnFilterJoin,
  ColumnFilterValue,
  ParsedDateFilter,
  ParsedNumberFilter,
  ParsedTextFilter,
} from '../model/gridTypes.unbound';
import {
  OPS_BY_TYPE,
  buildDateCondition,
  buildNumberCondition,
  buildTextCondition,
  filterValueToItems,
  ng,
  numberConditionToItems,
  ok,
  setToItems,
  textConditionToItems,
  dateConditionToItems,
  type AskColumn,
  type AskFilterType,
  type Built,
  type GridAskExtension,
  type GridAskFilter,
  type GridAskOp,
} from './gridAsk';
import {
  hasFirstColumnFilterCondition,
  readColumnFilterSecond,
  toParsedTextFilterFromTextValue,
  toTextLikeColumnFilterValue,
} from './columnFilterConditions';
import { formatLocaleText } from './localeTextFilters';

/** 道具が読み書きする条件(/ai の答えの条件 + 2 つ目の条件のつなぎ。1 つ目と選ぶ値は null)。 */
export type GridAgentFilterItem = GridAskFilter & { join: ColumnFilterJoin | null };

// 文字の列(text / date)で使える条件(フィルター画面の条件の選択と同じ)。
const TEXT_LIKE_OPS: readonly GridAskOp[] = ['contains', 'equals', 'startsWith', 'endsWith', 'blank', 'notBlank', 'clear'];

const AGENT_OPS_BY_TYPE: Record<AskFilterType, readonly GridAskOp[]> = {
  ...OPS_BY_TYPE,
  text: TEXT_LIKE_OPS,
  date: TEXT_LIKE_OPS,
};

/** set_view の決まり(gridAskViewRules の後ろに足す)。 */
export const gridAgentConditionRules: readonly string[] = [
  '- "join" is null for a column\'s first condition. To add a second condition to a column marked "second condition allowed", write it with join "and" (both must match) or "or" (either matches); it joins the column\'s first condition (the one in this call, or in refine mode the current one). Values (in, notIn) cannot be a second condition.',
  '- Writing a condition for a column replaces that column\'s conditions (both the first and the second; the values picked with in/notIn stay). To keep a second condition, write both again.',
];

const readJoin = (raw: unknown): ColumnFilterJoin | null | 'bad' => {
  if (raw === undefined || raw === null) {
    return null;
  }
  const text = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (text === '') {
    return raw === '' ? null : 'bad';
  }
  return text === 'and' || text === 'or' ? text : 'bad';
};

const withJoin = (items: GridAskFilter[], join: ColumnFilterJoin | null): GridAgentFilterItem[] =>
  items.map((item) => ({ ...item, join }));

// 今の条件を道具の形で書きます(1 つ目 → 2 つ目 → 選んだ値の順)。
const filterValueToAgentItems = (key: string, value: ColumnFilterValue): GridAgentFilterItem[] => {
  switch (value.kind) {
    case 'text':
    case 'date': {
      if (!hasFirstColumnFilterCondition(value)) {
        return [];
      }
      const second = readColumnFilterSecond(value);
      return [
        ...withJoin(textConditionToItems(key, toParsedTextFilterFromTextValue(value)), null),
        ...(second ? withJoin(textConditionToItems(key, second.condition), second.join) : []),
      ];
    }
    case 'number': {
      if (!value.parsed) {
        return [];
      }
      const second = readColumnFilterSecond(value);
      return [
        ...withJoin(numberConditionToItems(key, value.parsed), null),
        ...(second ? withJoin(numberConditionToItems(key, second.condition), second.join) : []),
      ];
    }
    case 'numberSet': {
      const second = readColumnFilterSecond(value);
      return [
        ...withJoin(value.condition ? numberConditionToItems(key, value.condition) : [], null),
        ...(second ? withJoin(numberConditionToItems(key, second.condition), second.join) : []),
        ...withJoin(setToItems(key, value.set), null),
      ];
    }
    case 'textSet': {
      const second = readColumnFilterSecond(value);
      return [
        ...withJoin(value.condition ? textConditionToItems(key, value.condition) : [], null),
        ...(second ? withJoin(textConditionToItems(key, second.condition), second.join) : []),
        ...withJoin(setToItems(key, value.set), null),
      ];
    }
    case 'dateSet': {
      const second = readColumnFilterSecond(value);
      return [
        ...withJoin(value.condition ? dateConditionToItems(key, value.condition) : [], null),
        ...(second ? withJoin(dateConditionToItems(key, second.condition), second.join) : []),
        ...withJoin(setToItems(key, value.set), null),
      ];
    }
    default:
      return withJoin(filterValueToItems(key, value), null);
  }
};

// 2 つ目の条件(列の種類で 1 つ目と同じ形)。
const buildSecondCondition = <T extends object,>(
  column: AskColumn<T>,
  op: GridAskOp,
  filter: Record<string, unknown>,
  context: Parameters<GridAskExtension<T>['build']>[3],
): Built<ParsedNumberFilter | ParsedTextFilter | ParsedDateFilter> => {
  switch (column.filterType) {
    case 'number':
    case 'numberSet':
      return buildNumberCondition(op, filter, context.t);
    case 'text':
    case 'textSet':
    case 'date':
      return buildTextCondition(op, filter, context.t);
    case 'dateSet':
      return buildDateCondition(column, op, filter, context.t);
    default:
      return ng(context.t.secondConditionUnavailable);
  }
};

const stripSecond = (value: ColumnFilterValue): ColumnFilterValue => {
  if (!('second' in value) || value.second === undefined) {
    return value;
  }
  const next = { ...value };
  delete (next as { second?: unknown }).second;
  return next;
};

/**
 * set_view / get_view の差し込み口を作ります(set_view を 1 回呼ぶたびに作る = 2 つ目の条件を 1 列に 1 つまでの数えを持つ)。
 * conditionsOf はその列に置ける条件の数(列の filterConditions > グリッドの filterConditions > 1)。
 */
export const createAgentAskExtension = <T extends object,>(
  conditionsOf: (column: AskColumn<T>) => 1 | 2,
): GridAskExtension<T> => {
  const seconds = new Set<string>();
  return {
    ops: AGENT_OPS_BY_TYPE,
    items: filterValueToAgentItems,
    build: (column, op, filter, context, repeated, fallback) => {
      const { t } = context;
      const join = readJoin(filter.join);
      if (join === 'bad') {
        return ng(formatLocaleText(t.operatorUnavailable, { operator: formatLocaleText(t.quote, { text: String(filter.join) }) }));
      }
      const filterType = column.filterType as AskFilterType;
      if (join === null) {
        if (repeated) {
          return fallback();
        }
        if ((filterType === 'text' || filterType === 'date') && op !== 'contains') {
          const parsed = buildTextCondition(op, filter, t);
          return 'error' in parsed ? parsed : ok(toTextLikeColumnFilterValue(filterType, parsed.value));
        }
        const built = fallback();
        // 条件を書いたら 2 つ目は外します(選んだ値だけを書いたときは条件も 2 つ目もそのまま)。
        return 'error' in built || op === 'in' || op === 'notIn' ? built : ok(stripSecond(built.value));
      }
      if (op === 'in' || op === 'notIn') {
        return ng(t.secondConditionNoValues);
      }
      if (conditionsOf(column) !== 2) {
        return ng(t.secondConditionUnavailable);
      }
      if (seconds.has(column.key)) {
        return ng(t.oneSecondCondition);
      }
      const base = context.base;
      if (base === undefined || base.kind !== filterType || !hasFirstColumnFilterCondition(base)) {
        return ng(t.secondConditionNeedsFirst);
      }
      const condition = buildSecondCondition(column, op, filter, context);
      if ('error' in condition) {
        return condition;
      }
      seconds.add(column.key);
      return ok({ ...base, second: { join, condition: condition.value } } as ColumnFilterValue);
    },
  };
};

/** 答えの条件の並びを、2 つ目の条件(join あり)が後ろになるように並べ直します(同じ答えの 1 つ目の後に読むため)。 */
export const withSecondConditionsLast = (answer: unknown): unknown => {
  if (!answer || typeof answer !== 'object' || Array.isArray(answer)) {
    return answer;
  }
  const filters = (answer as { filters?: unknown }).filters;
  if (!Array.isArray(filters)) {
    return answer;
  }
  const hasJoin = (item: unknown): boolean => {
    if (!item || typeof item !== 'object') {
      return false;
    }
    const join = readJoin((item as { join?: unknown }).join);
    return join === 'and' || join === 'or';
  };
  return { ...answer, filters: [...filters.filter((item) => !hasJoin(item)), ...filters.filter(hasJoin)] };
};

/** 答えの形(JSON Schema)の条件に join の欄を足します。 */
export const withJoinField = (schema: Record<string, unknown>): Record<string, unknown> => {
  const properties = schema.properties as Record<string, Record<string, unknown>>;
  const filters = properties.filters as { items: { required: string[]; properties: Record<string, unknown> } };
  return {
    ...schema,
    properties: {
      ...properties,
      filters: {
        ...filters,
        items: {
          ...filters.items,
          required: [...filters.items.required, 'join'],
          properties: {
            ...filters.items.properties,
            join: { anyOf: [{ type: 'string', enum: ['and', 'or'] }, { type: 'null' }] },
          },
        },
      },
    },
  };
};

/** 列の説明の行に、2 つ目の条件を使えることを書き足します。 */
export const describeAgentColumnLine = (line: string, conditions: 1 | 2): string =>
  conditions === 2 && !line.endsWith(': no ops.') ? `${line}; second condition allowed (join and/or)` : line;