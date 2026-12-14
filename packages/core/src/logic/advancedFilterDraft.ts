// 追加(1.21.0 / 詳細フィルター): ツールパネルの「フィルター」のタブの詳細フィルターの組み立ての画面の下書きです(React 非依存。
//   React 版・Solid 版の画面が共有します)。
//   - 画面で作れるのは 2 段(一番外の条件とまとまり + まとまりの中の条件)。条件は「列・条件の種類・値」の 1 行です。
//   - 下書きは「適用」で詳細フィルター(GridAdvancedFilter)になります(buildAdvancedFilterFromDraft)。値の入っていない条件と
//     読めない値の条件は使いません(画面は列の枠を点線にする)。
//   - 開いたときは今の詳細フィルターから下書きを作ります(draftFromAdvancedFilter)。画面の 1 行で表せない条件(2 つ目の条件・
//     選んだ値も持つ条件・日付のプリセット・custom・3 段目のまとまりなど。applyState で入れたもの)は「変えられない条件」として
//     要約の文と × だけを出し、適用するときはそのまま残します。開いたときから変えていない条件も元の記述子のまま返します
//     (列フィルターの種類の書き方が違っても「適用していない変更」にしないため)。
//   - 条件の記述子は列フィルターと同じ形を、その列のフィルターの種類('auto' は決めた種類)で作ります(評価も列フィルターと同じ)。
//     選ぶ条件(set / select の列)は kind: 'set' の include にし、「のどれでもない」は not で裏返します。
import type {
  ColumnFilterJoin,
  ColumnFilterUiType,
  ColumnFilterValue,
  GridAdvancedFilter,
  GridAdvancedFilterCondition,
  GridAdvancedFilterGroup,
  GridAdvancedFilterItem,
  ParsedDateFilter,
  ParsedNumberFilter,
  ParsedTextFilter,
} from '../model/gridTypes.unbound';
import { isAdvancedFilterGroup } from './advancedFilterShape';
import { readColumnFilterSecond } from './columnFilterConditions';
import { parseNumberText } from './editorValues';
import { formatParsedNumberFilter } from './numberFilterCondition';
import type { FilterLocaleText } from './localeTextFilters';

// 値の種類(画面の値の欄の形)。
export type AdvancedFilterValueKind = 'text' | 'number' | 'date' | 'choice';

// 条件の種類。
export type AdvancedFilterOperator =
  | 'contains'
  | 'notContains'
  | 'equals'
  | 'notEquals'
  | 'startsWith'
  | 'endsWith'
  | 'greaterThanOrEqual'
  | 'greaterThan'
  | 'lessThanOrEqual'
  | 'lessThan'
  | 'between'
  | 'onOrAfter'
  | 'onOrBefore'
  | 'anyOf'
  | 'noneOf'
  | 'blank'
  | 'notBlank';

// 値の種類ごとに選べる条件の種類(並びは画面の並び。先頭が既定)。
export const ADVANCED_FILTER_OPERATORS: Readonly<Record<AdvancedFilterValueKind, readonly AdvancedFilterOperator[]>> = {
  text: ['contains', 'notContains', 'equals', 'notEquals', 'startsWith', 'endsWith', 'blank', 'notBlank'],
  number: [
    'greaterThanOrEqual',
    'lessThanOrEqual',
    'greaterThan',
    'lessThan',
    'equals',
    'notEquals',
    'between',
    'blank',
    'notBlank',
  ],
  date: ['onOrAfter', 'onOrBefore', 'equals', 'notEquals', 'between', 'blank', 'notBlank'],
  choice: ['anyOf', 'noneOf'],
};

// 条件の種類が値の欄をいくつ持つか(0 = 値なし・1 = 1 つ・2 = 範囲・'choice' = 選ぶ)。
export const advancedFilterOperatorArity = (operator: AdvancedFilterOperator): 0 | 1 | 2 | 'choice' => {
  switch (operator) {
    case 'blank':
    case 'notBlank':
      return 0;
    case 'between':
      return 2;
    case 'anyOf':
    case 'noneOf':
      return 'choice';
    default:
      return 1;
  }
};

// 列のフィルターの種類から値の種類を決めます(絞り込めない列 = custom / 種類の無い列は null)。
export const resolveAdvancedFilterValueKind = (
  filterType: ColumnFilterUiType | null | undefined,
): AdvancedFilterValueKind | null => {
  switch (filterType) {
    case 'text':
    case 'textSet':
    case 'date':
      return 'text';
    case 'number':
    case 'numberSet':
      return 'number';
    case 'dateSet':
      return 'date';
    case 'set':
    case 'select':
      return 'choice';
    default:
      return null;
  }
};

// ── 下書きの形 ──────────────────────────────────

export type AdvancedFilterDraftCondition = {
  id: string;
  type: 'condition';
  columnKey: string;
  operator: AdvancedFilterOperator;
  // 1 つ目の値(範囲の始め)。数・日付・文字の欄の打った文字のまま。
  value: string;
  // 範囲の終わり。
  valueTo: string;
  // 選ぶ条件の値(候補の value)。
  values: string[];
  // 画面の 1 行で表せない条件(要約と × だけを出し、適用ではそのまま残す)。
  fixed?: GridAdvancedFilterItem | undefined;
  // 開いたときの条件(変えるまでは適用でこのまま返す)。
  origin?: GridAdvancedFilterCondition | undefined;
};

export type AdvancedFilterDraftGroup = {
  id: string;
  type: 'group';
  join: ColumnFilterJoin;
  items: AdvancedFilterDraftCondition[];
};

export type AdvancedFilterDraftItem = AdvancedFilterDraftCondition | AdvancedFilterDraftGroup;

export type AdvancedFilterDraft = {
  join: ColumnFilterJoin;
  items: AdvancedFilterDraftItem[];
};

// 列のフィルターの種類を引く口(画面が渡す。'auto' は決めた種類、絞り込めない列は null)。
export type AdvancedFilterTypeResolver = (columnKey: string) => ColumnFilterUiType | null;

let nextDraftId = 0;
const createDraftId = (): string => {
  nextDraftId += 1;
  return `ssg-af-${nextDraftId}`;
};

export const EMPTY_ADVANCED_FILTER_DRAFT: AdvancedFilterDraft = { join: 'and', items: [] };

// 列の新しい条件(その列の既定の条件の種類)。
export const createAdvancedFilterDraftCondition = (
  columnKey: string,
  filterType: ColumnFilterUiType | null,
): AdvancedFilterDraftCondition => {
  const kind = resolveAdvancedFilterValueKind(filterType) ?? 'text';
  return {
    id: createDraftId(),
    type: 'condition',
    columnKey,
    operator: ADVANCED_FILTER_OPERATORS[kind][0],
    value: '',
    valueTo: '',
    values: [],
  };
};

// ── 詳細フィルター → 下書き ─────────────────────────

const TEXT_OPERATOR_BY_MODE: Readonly<Record<string, AdvancedFilterOperator>> = {
  contains: 'contains',
  equals: 'equals',
  startsWith: 'startsWith',
  endsWith: 'endsWith',
  blank: 'blank',
  notBlank: 'notBlank',
};

const NUMBER_OPERATOR_BY_SIGN: Readonly<Record<string, AdvancedFilterOperator>> = {
  '>=': 'greaterThanOrEqual',
  '>': 'greaterThan',
  '<=': 'lessThanOrEqual',
  '<': 'lessThan',
  '=': 'equals',
  '!=': 'notEquals',
};

type DraftFields = Pick<AdvancedFilterDraftCondition, 'operator' | 'value' | 'valueTo' | 'values'>;

const fields = (operator: AdvancedFilterOperator, value = '', valueTo = '', values: string[] = []): DraftFields => ({
  operator,
  value,
  valueTo,
  values,
});

const readTextCondition = (condition: ParsedTextFilter, not: boolean): DraftFields | null => {
  const operator = TEXT_OPERATOR_BY_MODE[condition.mode];
  if (operator === undefined) {
    return null;
  }
  const value = 'value' in condition ? condition.value : '';
  if (!not) {
    return fields(operator, value);
  }
  if (operator === 'contains') {
    return fields('notContains', value);
  }
  if (operator === 'equals') {
    return fields('notEquals', value);
  }
  return null;
};

const readNumberCondition = (condition: ParsedNumberFilter): DraftFields | null => {
  switch (condition.mode) {
    case 'comparison': {
      const operator = NUMBER_OPERATOR_BY_SIGN[condition.operator];
      return operator === undefined ? null : fields(operator, String(condition.value));
    }
    case 'range':
      return fields('between', String(condition.min), String(condition.max));
    case 'blank':
    case 'notBlank':
      return fields(condition.mode);
    default:
      return null;
  }
};

const readDateCondition = (condition: ParsedDateFilter): DraftFields | null => {
  switch (condition.mode) {
    case 'onOrAfter':
    case 'onOrBefore':
    case 'equals':
    case 'notEquals':
      return fields(condition.mode, condition.value);
    case 'range':
      return fields('between', condition.from, condition.to);
    case 'blank':
    case 'notBlank':
      return fields(condition.mode);
    default:
      // プリセット(今日・今月など)は画面では作らない(変えられない条件として残す)。
      return null;
  }
};

// 記述子を画面の 1 行へ読みます(表せなければ null = 変えられない条件)。列の値の種類と合わない記述子も null。
const readConditionFields = (
  condition: GridAdvancedFilterCondition,
  kind: AdvancedFilterValueKind | null,
): DraftFields | null => {
  const value: ColumnFilterValue = condition.filter;
  const not = condition.not === true;
  if (kind === null || readColumnFilterSecond(value) !== null) {
    return null;
  }
  switch (value.kind) {
    case 'text':
    case 'date':
      return kind === 'text' ? readTextCondition({ mode: value.mode ?? 'contains', value: value.value } as ParsedTextFilter, not) : null;
    case 'textSet':
      return kind === 'text' && value.set === null && value.condition ? readTextCondition(value.condition, not) : null;
    case 'number':
      return kind === 'number' && !not && value.parsed ? readNumberCondition(value.parsed) : null;
    case 'numberSet':
      return kind === 'number' && !not && value.set === null && value.condition ? readNumberCondition(value.condition) : null;
    case 'dateSet':
      return kind === 'date' && !not && value.set === null && value.condition ? readDateCondition(value.condition) : null;
    case 'set': {
      // 「のどれでもない」は include + not(複数選択の列では exclude の意味が「外した値以外のどれかを含む」なので)。
      //   not の無い exclude(applyState で入れたもの)も「のどれでもない」として読みます(1 つの値の列では同じ意味)。
      if (kind !== 'choice') {
        return null;
      }
      const include = (value.mode ?? 'include') === 'include';
      if (not && !include) {
        return null;
      }
      return fields(include && !not ? 'anyOf' : 'noneOf', '', '', [...value.values]);
    }
    case 'select':
      return kind === 'choice' ? fields(not ? 'noneOf' : 'anyOf', '', '', [value.value]) : null;
    default:
      return null;
  }
};

const fixedCondition = (item: GridAdvancedFilterItem, columnKey: string): AdvancedFilterDraftCondition => ({
  id: createDraftId(),
  type: 'condition',
  columnKey,
  operator: 'contains',
  value: '',
  valueTo: '',
  values: [],
  fixed: item,
});

const readDraftCondition = (
  condition: GridAdvancedFilterCondition,
  resolveFilterType: AdvancedFilterTypeResolver,
): AdvancedFilterDraftCondition => {
  const read = readConditionFields(condition, resolveAdvancedFilterValueKind(resolveFilterType(condition.columnKey)));
  if (read === null) {
    return fixedCondition(condition, condition.columnKey);
  }
  return { id: createDraftId(), type: 'condition', columnKey: condition.columnKey, ...read, origin: condition };
};

// 今の詳細フィルターから下書きを作ります(無ければ空)。
export const draftFromAdvancedFilter = (
  filter: GridAdvancedFilter | null | undefined,
  resolveFilterType: AdvancedFilterTypeResolver,
): AdvancedFilterDraft => {
  if (!filter) {
    return { join: 'and', items: [] };
  }
  const items: AdvancedFilterDraftItem[] = filter.items.map((item): AdvancedFilterDraftItem => {
    if (!isAdvancedFilterGroup(item)) {
      return readDraftCondition(item, resolveFilterType);
    }
    return {
      id: createDraftId(),
      type: 'group',
      join: item.join === 'or' ? 'or' : 'and',
      items: item.items.map((child) =>
        isAdvancedFilterGroup(child)
          ? // 3 段目のまとまりは画面では変えない(まとまりごと残す)。
            fixedCondition(child, '')
          : readDraftCondition(child, resolveFilterType),
      ),
    };
  });
  return { join: filter.join === 'or' ? 'or' : 'and', items };
};

// ── 下書き → 詳細フィルター ─────────────────────────

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const readDateKey = (text: string): string | null => {
  const trimmed = text.trim();
  return DATE_KEY_PATTERN.test(trimmed) ? trimmed : null;
};

const TEXT_MODE_BY_OPERATOR: Partial<Record<AdvancedFilterOperator, [ParsedTextFilter['mode'], boolean]>> = {
  contains: ['contains', false],
  notContains: ['contains', true],
  equals: ['equals', false],
  notEquals: ['equals', true],
  startsWith: ['startsWith', false],
  endsWith: ['endsWith', false],
  blank: ['blank', false],
  notBlank: ['notBlank', false],
};

const buildTextCondition = (
  columnKey: string,
  filterType: ColumnFilterUiType,
  draft: AdvancedFilterDraftCondition,
): GridAdvancedFilterCondition | null => {
  const entry = TEXT_MODE_BY_OPERATOR[draft.operator];
  if (entry === undefined) {
    return null;
  }
  const [mode, not] = entry;
  const text = draft.value.trim();
  if (mode !== 'blank' && mode !== 'notBlank' && text === '') {
    return null;
  }
  const parsed: ParsedTextFilter = mode === 'blank' || mode === 'notBlank' ? { mode } : { mode, value: text };
  let filter: ColumnFilterValue;
  if (filterType === 'textSet') {
    filter = { kind: 'textSet', condition: parsed, set: null };
  } else {
    const kind = filterType === 'date' ? 'date' : 'text';
    // 「含む」は mode を省きます(見出しのフィルター欄・列フィルターと同じ形)。
    filter =
      mode === 'contains'
        ? { kind, value: text }
        : { kind, value: 'value' in parsed ? parsed.value : '', mode };
  }
  return not ? { columnKey, filter, not: true } : { columnKey, filter };
};

const NUMBER_SIGN_BY_OPERATOR: Partial<Record<AdvancedFilterOperator, '>' | '>=' | '<' | '<=' | '=' | '!='>> = {
  greaterThanOrEqual: '>=',
  greaterThan: '>',
  lessThanOrEqual: '<=',
  lessThan: '<',
  equals: '=',
  notEquals: '!=',
};

const buildNumberCondition = (
  columnKey: string,
  filterType: ColumnFilterUiType,
  draft: AdvancedFilterDraftCondition,
  texts: FilterLocaleText | undefined,
): GridAdvancedFilterCondition | null => {
  let parsed: ParsedNumberFilter;
  if (draft.operator === 'blank' || draft.operator === 'notBlank') {
    parsed = { mode: draft.operator };
  } else if (draft.operator === 'between') {
    const min = parseNumberText(draft.value);
    const max = parseNumberText(draft.valueTo);
    if (min === null || max === null) {
      return null;
    }
    parsed = { mode: 'range', min: Math.min(min, max), max: Math.max(min, max) };
  } else {
    const operator = NUMBER_SIGN_BY_OPERATOR[draft.operator];
    const value = parseNumberText(draft.value);
    if (operator === undefined || value === null) {
      return null;
    }
    parsed = { mode: 'comparison', operator, value };
  }
  const filter: ColumnFilterValue =
    filterType === 'numberSet'
      ? { kind: 'numberSet', condition: parsed, set: null }
      : { kind: 'number', raw: formatParsedNumberFilter(parsed, String, texts), parsed };
  return { columnKey, filter };
};

const buildDateCondition = (
  columnKey: string,
  draft: AdvancedFilterDraftCondition,
): GridAdvancedFilterCondition | null => {
  let parsed: ParsedDateFilter;
  switch (draft.operator) {
    case 'blank':
    case 'notBlank':
      parsed = { mode: draft.operator };
      break;
    case 'between': {
      const from = readDateKey(draft.value);
      const to = readDateKey(draft.valueTo);
      if (from === null || to === null) {
        return null;
      }
      parsed = from <= to ? { mode: 'range', from, to } : { mode: 'range', from: to, to: from };
      break;
    }
    case 'onOrAfter':
    case 'onOrBefore':
    case 'equals':
    case 'notEquals': {
      const value = readDateKey(draft.value);
      if (value === null) {
        return null;
      }
      parsed = { mode: draft.operator, value };
      break;
    }
    default:
      return null;
  }
  return { columnKey, filter: { kind: 'dateSet', condition: parsed, set: null } };
};

const buildChoiceCondition = (
  columnKey: string,
  draft: AdvancedFilterDraftCondition,
): GridAdvancedFilterCondition | null => {
  if ((draft.operator !== 'anyOf' && draft.operator !== 'noneOf') || draft.values.length === 0) {
    return null;
  }
  // 「のどれでもない」は include + not で作ります(set の exclude は複数選択の列で「外した値以外のどれかを含む」の意味のため)。
  const filter: ColumnFilterValue = { kind: 'set', mode: 'include', values: [...draft.values] };
  return draft.operator === 'anyOf' ? { columnKey, filter } : { columnKey, filter, not: true };
};

// 画面の 1 行から条件を作ります(値の入っていない・読めない値・絞り込めない列は null)。変えられない条件は記述子のまま、
//   開いたときから変えていない条件は元の記述子を返します。
export const buildAdvancedFilterItemFromDraft = (
  draft: AdvancedFilterDraftCondition,
  resolveFilterType: AdvancedFilterTypeResolver,
  texts?: FilterLocaleText,
): GridAdvancedFilterItem | null => {
  if (draft.fixed !== undefined) {
    return draft.fixed;
  }
  if (draft.origin !== undefined) {
    return draft.origin;
  }
  const filterType = resolveFilterType(draft.columnKey);
  switch (resolveAdvancedFilterValueKind(filterType)) {
    case 'text':
      return buildTextCondition(draft.columnKey, filterType as ColumnFilterUiType, draft);
    case 'number':
      return buildNumberCondition(draft.columnKey, filterType as ColumnFilterUiType, draft, texts);
    case 'date':
      return buildDateCondition(draft.columnKey, draft);
    case 'choice':
      return buildChoiceCondition(draft.columnKey, draft);
    default:
      return null;
  }
};

// 下書きから詳細フィルターを作ります(効く条件が無ければ null)。
export const buildAdvancedFilterFromDraft = (
  draft: AdvancedFilterDraft,
  resolveFilterType: AdvancedFilterTypeResolver,
  texts?: FilterLocaleText,
): GridAdvancedFilter | null => {
  const items: GridAdvancedFilterItem[] = [];
  for (const item of draft.items) {
    if (item.type === 'condition') {
      const built = buildAdvancedFilterItemFromDraft(item, resolveFilterType, texts);
      if (built !== null) {
        items.push(built);
      }
      continue;
    }
    const children: GridAdvancedFilterItem[] = [];
    for (const child of item.items) {
      const built = buildAdvancedFilterItemFromDraft(child, resolveFilterType, texts);
      if (built !== null) {
        children.push(built);
      }
    }
    if (children.length > 0) {
      const group: GridAdvancedFilterGroup = { join: item.join, items: children };
      items.push(group);
    }
  }
  return items.length === 0 ? null : { join: draft.join, items };
};

// 下書きを今の列の種類に合わせます(列の 'auto' の種類が行の読み込みで決まり直した・列の種類を変えた、など)。
//   - 列の種類が分からない(絞り込めない列になった)条件: 開いたときの条件があれば変えられない条件に、無ければそのまま
//     (画面は列の枠を点線にする)。
//   - 条件の種類が列の種類に合わない条件: 開いたときの条件があれば今の種類で読み直し(読めなければ変えられない条件)、
//     無ければ条件の種類をその種類の既定に戻して値を空にします。
//   変わらなければ同じ下書きを返します(画面の行の id とフォーカスを保つため)。
export const reconcileAdvancedFilterDraft = (
  draft: AdvancedFilterDraft,
  resolveFilterType: AdvancedFilterTypeResolver,
): AdvancedFilterDraft => {
  let changed = false;
  const reconcile = (condition: AdvancedFilterDraftCondition): AdvancedFilterDraftCondition => {
    if (condition.fixed !== undefined) {
      return condition;
    }
    const kind = resolveAdvancedFilterValueKind(resolveFilterType(condition.columnKey));
    if (kind !== null && ADVANCED_FILTER_OPERATORS[kind].includes(condition.operator)) {
      return condition;
    }
    if (condition.origin !== undefined) {
      changed = true;
      const read = readConditionFields(condition.origin, kind);
      return read === null
        ? { ...fixedCondition(condition.origin, condition.columnKey), id: condition.id }
        : { ...condition, ...read };
    }
    if (kind === null) {
      return condition;
    }
    changed = true;
    return { ...condition, operator: ADVANCED_FILTER_OPERATORS[kind][0], value: '', valueTo: '', values: [] };
  };
  const items = draft.items.map((item): AdvancedFilterDraftItem => {
    if (item.type === 'condition') {
      return reconcile(item);
    }
    const children = item.items.map(reconcile);
    return children.every((child, index) => child === item.items[index]) ? item : { ...item, items: children };
  });
  return changed ? { join: draft.join, items } : draft;
};

// 1 行の条件が効くか(画面は効かない行の列の枠を点線にする)。
// 値の欄の 1 つが読めない文字か(数・日付の列で、空でなく読めない。画面の欄の aria-invalid に使う。空の欄は「まだ」なので印を付けない)。
export const isAdvancedFilterDraftValueUnreadable = (kind: AdvancedFilterValueKind | null, text: string): boolean => {
  if (text.trim() === '') {
    return false;
  }
  if (kind === 'number') {
    return parseNumberText(text) === null;
  }
  if (kind === 'date') {
    return readDateKey(text) === null;
  }
  return false;
};

export const isAdvancedFilterDraftConditionComplete = (
  draft: AdvancedFilterDraftCondition,
  resolveFilterType: AdvancedFilterTypeResolver,
): boolean => buildAdvancedFilterItemFromDraft(draft, resolveFilterType) !== null;

// ── 下書きの操作(どれも新しい下書きを返す) ──────────────────

const mapConditions = (
  draft: AdvancedFilterDraft,
  map: (condition: AdvancedFilterDraftCondition) => AdvancedFilterDraftCondition,
): AdvancedFilterDraft => ({
  join: draft.join,
  items: draft.items.map((item) =>
    item.type === 'condition' ? map(item) : { ...item, items: item.items.map(map) },
  ),
});

// 条件を足します(groupId を渡せばそのまとまりの最後、無ければ一番外の最後)。
export const addAdvancedFilterDraftCondition = (
  draft: AdvancedFilterDraft,
  condition: AdvancedFilterDraftCondition,
  groupId?: string,
): AdvancedFilterDraft => {
  if (groupId === undefined) {
    return { join: draft.join, items: [...draft.items, condition] };
  }
  return {
    join: draft.join,
    items: draft.items.map((item) =>
      item.type === 'group' && item.id === groupId ? { ...item, items: [...item.items, condition] } : item,
    ),
  };
};

// まとまりを足します(最初の条件を 1 つ入れる。まとまりの既定のつなぎは一番外と逆 = 「すべて」の中の「いずれか」)。
export const addAdvancedFilterDraftGroup = (
  draft: AdvancedFilterDraft,
  condition: AdvancedFilterDraftCondition,
): AdvancedFilterDraft => ({
  join: draft.join,
  items: [
    ...draft.items,
    { id: createDraftId(), type: 'group', join: draft.join === 'and' ? 'or' : 'and', items: [condition] },
  ],
});

// 条件かまとまりを消します(条件の無くなったまとまりも消す)。
export const removeAdvancedFilterDraftItem = (draft: AdvancedFilterDraft, id: string): AdvancedFilterDraft => {
  const items: AdvancedFilterDraftItem[] = [];
  for (const item of draft.items) {
    if (item.id === id) {
      continue;
    }
    if (item.type === 'group') {
      const children = item.items.filter((child) => child.id !== id);
      if (children.length === 0) {
        continue;
      }
      items.push(children.length === item.items.length ? item : { ...item, items: children });
      continue;
    }
    items.push(item);
  }
  return { join: draft.join, items };
};

// 条件かまとまり(id)を消した後にフォーカスを移す行の id(段 6c / AF2-04): 同じ段の次の行、無ければ前の行。まとまりの最後の
//   条件を消すとまとまりごと消えるので、まとまりの次か前の行。どれも無ければ null(画面は「+ 条件」へ)。
export const resolveAdvancedFilterFocusAfterRemove = (draft: AdvancedFilterDraft, id: string): string | null => {
  const pick = (items: readonly { id: string }[], index: number) => items[index + 1]?.id ?? items[index - 1]?.id ?? null;
  const rootIndex = draft.items.findIndex((item) => item.id === id);
  if (rootIndex >= 0) {
    return pick(draft.items, rootIndex);
  }
  for (let index = 0; index < draft.items.length; index += 1) {
    const item = draft.items[index];
    if (item?.type !== 'group') {
      continue;
    }
    const childIndex = item.items.findIndex((child) => child.id === id);
    if (childIndex < 0) {
      continue;
    }
    return item.items.length > 1 ? pick(item.items, childIndex) : pick(draft.items, index);
  }
  return null;
};

// つなぎを変えます(groupId が無ければ一番外)。
export const setAdvancedFilterDraftJoin = (
  draft: AdvancedFilterDraft,
  join: ColumnFilterJoin,
  groupId?: string,
): AdvancedFilterDraft => {
  if (groupId === undefined) {
    return { join, items: draft.items };
  }
  return {
    join: draft.join,
    items: draft.items.map((item) => (item.type === 'group' && item.id === groupId ? { ...item, join } : item)),
  };
};

// 条件の 1 行を変えます。列を変えて値の種類が変わったら、条件の種類をその種類の既定に、値を空に戻します。条件の種類を
//   選ぶ条件と値の欄の条件の間で変えたら値を空にします。変えた行は開いたときの条件(origin)を外します。
export const updateAdvancedFilterDraftCondition = (
  draft: AdvancedFilterDraft,
  id: string,
  patch: Partial<Pick<AdvancedFilterDraftCondition, 'columnKey' | 'operator' | 'value' | 'valueTo' | 'values'>>,
  resolveFilterType: AdvancedFilterTypeResolver,
): AdvancedFilterDraft =>
  mapConditions(draft, (condition) => {
    if (condition.id !== id || condition.fixed !== undefined) {
      return condition;
    }
    const next: AdvancedFilterDraftCondition = { ...condition, ...patch };
    delete next.origin;
    if (patch.columnKey !== undefined && patch.columnKey !== condition.columnKey) {
      const before = resolveAdvancedFilterValueKind(resolveFilterType(condition.columnKey));
      const after = resolveAdvancedFilterValueKind(resolveFilterType(patch.columnKey)) ?? 'text';
      if (before !== after) {
        next.operator = ADVANCED_FILTER_OPERATORS[after][0];
        next.value = '';
        next.valueTo = '';
        next.values = [];
      } else if (after === 'choice') {
        // 選ぶ値は列ごとの候補なので、列を変えたら外します。
        next.values = [];
      }
    }
    if (patch.operator !== undefined && patch.operator !== condition.operator) {
      const beforeArity = advancedFilterOperatorArity(condition.operator);
      const afterArity = advancedFilterOperatorArity(patch.operator);
      if ((beforeArity === 'choice') !== (afterArity === 'choice')) {
        next.value = '';
        next.valueTo = '';
        next.values = [];
      }
    }
    return next;
  });

// 下書きの条件の数(変えられない条件も数える。まとまりは数えない)。
export const countAdvancedFilterDraftConditions = (draft: AdvancedFilterDraft): number =>
  draft.items.reduce((count, item) => count + (item.type === 'condition' ? 1 : item.items.length), 0);