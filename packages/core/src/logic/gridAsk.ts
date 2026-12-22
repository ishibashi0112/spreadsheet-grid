import type {
  ColumnFilterUiType,
  ColumnFilterValue,
  GridColumn,
  GridColumnState,
  GridFilterState,
  GridSortEntry,
  GridState,
  ParsedDateFilter,
  ParsedNumberFilter,
  ParsedTextFilter,
} from '../model/gridTypes.unbound';
// 追加(1.0 の準備): 公開型 GridAskOptions の列の型は、core の入口から公開している GridColumn<T, F> で書きます(下)。
import type { GridColumn as PublicGridColumn, GridColumnAiFilter } from '../model/gridTypes.core';
import { normalizeDateFilterPresets, type NormalizedDateFilterPreset } from './dateFilterPresets';
import { parseNumberText } from './editorValues';
import { createColumnFilterDescribeOptions, describeColumnFilterValue } from './filterSummary';
import { formatDateKey, toDateKey } from './filtering';
import {
  cloneAdvancedFilter,
  cloneColumnFilterValue,
  isSameColumnFilterValue,
  isSameFilterState,
  isSameSortState,
} from './gridState';
import { isAiFixedColumnFilter } from './columnFilterConditions';
import { readWithSchema, toJsonSchema, type SchemaReadResult } from './aiSchema';
import { isEmptyCustomFilterValue } from './customFilter';
import { formatParsedNumberFilter } from './numberFilterCondition';
// 追加(英語対応): /ai の文言(既定 = 日本語)。
import { resolveGridAskLocaleText, type GridAskLocaleText, type GridAskOp } from './gridAskLocaleText';
import { formatLocaleText } from './localeTextFilters';
import { resolveStaticColumnEditor } from './columnEditor';

// 追加(ことばで絞り込み): 利用者の文(「東京の在庫が 10 個以下を高い順に」)を AI に渡す頼みへ組み立て、
//   AI の答えを検査して GridState(フィルター / 並び / 検索 / 列の表示)へ変える純ロジックです。
//   グリッドは AI を呼びません。利用側の ask(自分のサーバー → 好きな AI)が頼みを受けて答えを返します。
//   - 送るのは列の key / title / 使える条件 / 列定義にある候補 / 今の条件 / 利用者の文だけ(行のデータは送らない)。
//   - AI が使える条件は、その列のフィルター画面で手で入れられる条件と同じ(列の filterType で決まる)。
//     filterType の無い列は絞り込めない(並び替えと表示の切り替えだけ)。custom の列は、列に ai.filter があるときだけ
//     customFilters で入れられる(2.6.0。値の形はアプリのスキーマで検査し、parse で条件の値にする)。
//   - 答えはすべて検査し、無い列・その列で使えない条件・候補に無い値は捨てて、捨てた理由を日本語で返す。
//   React 版の入口 `/ai`(GridAskBar / useGridAsk)が使い、サーバー側や他のフレームワークからも使えます。

// AI が答えに書く条件の種類です(列ごとに使えるものは filterType で決まります)。
// 変更(英語対応): 定義は gridAskLocaleText.ts へ移しました(文言の表が条件ごとの名前を持つため)。
export type { GridAskOp };

// 答えの 1 件のフィルターです。使わない欄は null。数と日付も文字列で書きます('10000' / '2026-10-01')。
export type GridAskFilter = {
  column: string;
  op: GridAskOp;
  value: string | null;
  values: string[] | null;
  to: string | null;
};

export type GridAskSort = {
  column: string;
  direction: 'asc' | 'desc';
};

// AI の答えの形です(request.schema の JSON Schema と同じ)。
// 追加(2.6.0): アプリの自前の絞り込み(filterType: 'custom' で ai.filter のある列)1 件です。value は条件の JSON の文字(null で外す)。
export type GridAskCustomFilter = {
  column: string;
  value: string | null;
};

export type GridAskAnswer = {
  mode: 'replace' | 'refine';
  filters: GridAskFilter[];
  // 追加(2.6.0): ai.filter のある列があるときだけ schema に入ります。
  customFilters?: GridAskCustomFilter[] | undefined;
  sort: GridAskSort[] | null;
  search: string | null;
  hide: string[];
  show: string[];
  unsupported: string | null;
};

// ask に渡す頼みです。system はいつも同じ文、prompt は列の説明と今の条件と利用者の文、
//   schema は答えの形(JSON Schema。Claude の構造化出力 / OpenAI の strict な出力にそのまま渡せる形)、
//   text は利用者が書いた文そのものです(ログや回数の制限に使えます)。
export type GridAskRequest = {
  system: string;
  prompt: string;
  schema: Record<string, unknown>;
  text: string;
};

export type GridAskOptions<T extends object> = {
  // グリッドと同じ列定義です。AI に見せるのは key / title / filterType / 候補(filterOptions / select エディタの
  //   選択肢)/ dateSet のプリセットだけです。
  // 変更(1.0 の準備): 内部の束縛(gridTypes.unbound の GridColumn<T>)で書くと、利用側が options.columns を推論のまま
  //   export したときの d.ts に core の内部のパスが書かれていたので、core の入口から公開している GridColumn<T, F> を
  //   F = any で書きます(中身は今までと同じ。描画ノード / style は見ないので、React / ほかのフレームワークの列をそのまま
  //   受ける。gridTypes.unbound の冒頭と同じ理由)。
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- 描画ノード / style は素通し(上のコメント)
  columns: readonly PublicGridColumn<T, any>[];
  // 列ごとの補足(単位や値の書き方)。false でその列を AI に見せません(その列の条件も変えません)。
  columnHints?: Readonly<Record<string, string | false>> | undefined;
  // 列の条件(フィルター)を変えてよいか(既定 true)。グリッドの enableColumnFilter を false にしているときは
  //   false にします(表の見出しから外せない条件を入れないため)。
  allowFilter?: boolean | undefined;
  // 並びを変えてよいか(既定 true)。グリッドの enableSorting を false にしているときは false にします。
  allowSort?: boolean | undefined;
  // グローバル検索の文字を変えてよいか(既定 true)。enableGlobalFilter を false にしているときは false にします。
  allowSearch?: boolean | undefined;
  // 列を隠す・見せるのを許すか(既定 false)。列の表示の反映には onColumnsChange が要るため opt-in です。
  allowColumnVisibility?: boolean | undefined;
  // 「今日」です(既定 new Date())。プロンプトの日付と、テストで日付を固定するために使います。
  now?: Date | undefined;
  // 追加(英語対応): 文言(使えなかった理由・チップ・バーの表示。既定は日本語、英語は gridAskLocaleTextEn)。
  localeText?: Partial<GridAskLocaleText> | undefined;
};

export type GridAskResult =
  | {
      ok: true;
      // 反映する状態です(columnWidths は今の値のまま。columns は今の列メタに表示の変更を足したもの)。
      state: GridState;
      // 今の状態からフィルター / 並び / 検索 / 列の表示のどれかが変わるか。
      changed: boolean;
      // 使えなかった部分(localeText の文言。既定は日本語)。
      dropped: string[];
      // 追加(1.21.0 の実アプリの点検 AF4-04): AI では変えずに残した条件(詳細フィルター。localeText の文言)。使えなかった
      //   部分ではないので dropped とは分けます(無ければ空の配列)。
      // 変更(2.0.0): replace で残した、AI が変えない条件の列(`conditionsKept`)もここ(1.x は dropped)。
      kept?: string[] | undefined;
      // AI が「できなかった」と書いてきた文(無ければ null)。
      unsupported: string | null;
    }
  | {
      ok: false;
      message: string;
    };

// 反映した条件の表示(チップ)1 件です。id は removeGridAskItem に渡します。
export type GridAskItem = {
  id: string;
  label: string;
  text: string;
};

// ── 列ごとの条件 ──

const COMPARISON_OPS = ['=', '!=', '>', '>=', '<', '<='] as const;
type ComparisonOp = (typeof COMPARISON_OPS)[number];

const ALL_OPS: readonly GridAskOp[] = [
  ...COMPARISON_OPS,
  'between',
  'contains',
  'equals',
  'startsWith',
  'endsWith',
  'onOrAfter',
  'onOrBefore',
  'notEquals',
  'preset',
  'blank',
  'notBlank',
  'in',
  'notIn',
  'clear',
];

export type AskFilterType = Exclude<ColumnFilterUiType, 'custom'>;

// filterType ごとに AI が使える条件です(フィルター画面の演算子と同じ並び)。
export const OPS_BY_TYPE: Record<AskFilterType, readonly GridAskOp[]> = {
  text: ['contains', 'clear'],
  date: ['contains', 'clear'],
  select: ['equals', 'clear'],
  set: ['in', 'notIn', 'clear'],
  number: [...COMPARISON_OPS, 'between', 'blank', 'notBlank', 'clear'],
  numberSet: [...COMPARISON_OPS, 'between', 'blank', 'notBlank', 'in', 'notIn', 'clear'],
  textSet: ['contains', 'equals', 'startsWith', 'endsWith', 'blank', 'notBlank', 'in', 'notIn', 'clear'],
  dateSet: ['between', 'onOrAfter', 'onOrBefore', 'equals', 'notEquals', 'preset', 'blank', 'notBlank', 'in', 'notIn', 'clear'],
};

// プロンプトに書く列の種類です。
const TYPE_WORDS: Record<AskFilterType, string> = {
  text: 'text',
  textSet: 'text',
  number: 'number',
  numberSet: 'number',
  date: 'date written as text',
  dateSet: 'date',
  select: 'choice (one value)',
  set: 'choice',
};

// 変更(英語対応): 使えなかった理由に出す条件の名前は文言の表(localeText の operatorLabels)へ移しました。

// プロンプトに並べる候補の上限です(残りは件数だけ書きます。検査は全候補で行います)。
const LISTED_OPTION_LIMIT = 50;
// 答えの大きさの上限です(長すぎる答えでグリッドの状態を膨らませないため。切り詰めずに、超えた分は理由を出して捨てる)。
//   TEXT_LIMIT は条件と検索の文字、VALUE_TEXT_LIMIT は選ぶ値 1 つ、VALUES_LIMIT は 1 列で選ぶ値の数です。
export const TEXT_LIMIT = 200;
const VALUE_TEXT_LIMIT = 1000;
const VALUES_LIMIT = 1000;
const UNSUPPORTED_LIMIT = 300;
// Current view に並べる今の選択の上限です(残りは "more": 件数。AI が同じ op のまま言い直したときは残りも残す)。
const VIEW_VALUES_LIMIT = 500;
// 列の key を enum にする列数の上限です(enum の総数に上限がある AI がある。超えたら文字列にして検査で守る)。
const COLUMN_ENUM_LIMIT = 100;
// 使えなかった理由の件数と、理由に引く答えの文字の上限です。
const DROPPED_LIMIT = 20;
const QUOTE_LIMIT = 40;

export type AskOption = { value: string; label: string };

export type AskColumn<T extends object> = {
  column: GridColumn<T>;
  key: string;
  title: string;
  hint: string | null;
  // null = 絞り込めない列(filterType なし / custom)。
  filterType: AskFilterType | null;
  ops: readonly GridAskOp[];
  // null = 候補が列定義に無い(行から集める列。値は検査せずに受け取ります)。
  options: AskOption[] | null;
  presets: NormalizedDateFilterPreset[];
  // 追加(2.6.0): filterType: 'custom' の列の、AI が使える形(ai.filter。無ければ null = 利用者だけが変えられる)。
  //   custom でない列と、条件を変えられない表(allowFilter: false)では undefined。
  custom: GridColumnAiFilter | null | undefined;
};

// 'auto' の列の種類です。フィルター画面と同じく適用中の記述子の kind を優先し、無ければ editor の種類
//   (number → numberSet / date → dateSet)、それも無ければ 'text'(含む だけ)。行のデータは見ません
//   (値からの推定は serverSide でもしない規則と揃え、AI が入れた kind がそのまま画面の種類になるようにします)。
const resolveAutoFilterType = <T extends object,>(
  column: GridColumn<T>,
  current: ColumnFilterValue | undefined,
): AskFilterType => {
  if (
    current?.kind === 'numberSet' ||
    current?.kind === 'textSet' ||
    current?.kind === 'dateSet' ||
    current?.kind === 'text'
  ) {
    return current.kind;
  }
  // 変更(1.11.0 / 行ごとのエディタ): 行の無い所なので、列の editor で決めます(editorForRow は見ない)。
  const editorType = resolveStaticColumnEditor(column)?.type;
  if (editorType === 'number') {
    return 'numberSet';
  }
  if (editorType === 'date') {
    return 'dateSet';
  }
  return 'text';
};

export const resolveFilterType = <T extends object,>(
  column: GridColumn<T>,
  current: ColumnFilterValue | undefined,
): AskFilterType | null => {
  const filterType = column.filterType;
  if (filterType === undefined || filterType === 'custom') {
    return null;
  }
  return filterType === 'auto' ? resolveAutoFilterType(column, current) : filterType;
};

// 候補は filterOptions、無ければ select エディタの静的な選択肢です(行から集める候補は送りません)。
//   空の配列はグリッドと同じく「行から集める」= 候補なしです。
const resolveOptions = <T extends object,>(column: GridColumn<T>): AskOption[] | null => {
  const editor = resolveStaticColumnEditor(column);
  const source =
    column.filterOptions && column.filterOptions.length > 0
      ? column.filterOptions
      : editor?.type === 'select' && Array.isArray(editor.options)
        ? editor.options
        : [];
  return source.length > 0 ? source.map((option) => ({ value: option.value, label: option.label })) : null;
};

// 自分のキーだけを引きます(列の key が '__proto__' などでも prototype の値を返さない)。
export const ownValue = <V,>(record: Readonly<Record<string, V>> | undefined, key: string): V | undefined =>
  record !== undefined && Object.prototype.hasOwnProperty.call(record, key) ? record[key] : undefined;

export const resolveAskColumns = <T extends object,>(
  options: GridAskOptions<T>,
  state: GridState,
  ext?: GridAskExtension<T>,
): AskColumn<T>[] => {
  const opsByType = ext?.ops ?? OPS_BY_TYPE;
  const allowFilter = isAllowed(options.allowFilter, true);
  // 追加(英語対応): 組み込みのプリセットの名前(AI に見せる候補)も文言の表から。
  const presetTexts = options.localeText ? resolveGridAskLocaleText(options.localeText) : undefined;
  const result: AskColumn<T>[] = [];
  for (const column of options.columns) {
    const hint = ownValue(options.columnHints, column.key) ?? column.ai?.hint;
    if (hint === false) {
      continue;
    }
    const filterType = allowFilter ? resolveFilterType(column, ownValue(state.filters.columnFilters, column.key)) : null;
    const presets = filterType === 'dateSet' ? normalizeDateFilterPresets(column.dateFilterPresets, presetTexts) : [];
    const ops = filterType === null
      ? []
      : filterType === 'dateSet' && presets.length === 0
        ? opsByType.dateSet.filter((op) => op !== 'preset')
        : opsByType[filterType];
    result.push({
      column,
      key: column.key,
      title: column.title || column.key,
      hint: typeof hint === 'string' && hint.trim() !== '' ? hint.trim() : null,
      filterType,
      ops,
      options: filterType === null || filterType === 'text' || filterType === 'date' || filterType === 'number'
        ? null
        : resolveOptions(column),
      presets,
      custom: allowFilter && column.filterType === 'custom' ? (column.ai?.filter ?? null) : undefined,
    });
  }
  return result;
};

const isAllowed = (flag: boolean | undefined, fallback: boolean): boolean => flag ?? fallback;

// 追加(2.2.0 / エージェントの道具を広げる): エージェントの道具(logic/gridAgentFilters)が条件の扱いを広げる差し込み口です
//   (使える条件の表・今の条件の書き方・1 つの条件の組み立て)。GridAskBar は渡さないので、ことばで絞り込みは今までどおりです。
//   渡すと、AI が変えない条件の列(2 つ目の条件・「含む」以外の文字の条件)も見せて変えられる列として扱います。
//   build の fallback は今までの組み立て(同じ列への 2 つ目の書き込みなら「1 つの列に条件は 1 つ」)です。
export type GridAskExtension<T extends object> = {
  ops: Record<AskFilterType, readonly GridAskOp[]>;
  items: (key: string, value: ColumnFilterValue) => GridAskFilter[];
  build: (
    column: AskColumn<T>,
    op: GridAskOp,
    filter: Record<string, unknown>,
    context: BuildContext,
    repeated: boolean,
    fallback: () => Built<ColumnFilterValue>,
  ) => Built<ColumnFilterValue>;
};

// ── 今の条件を答えと同じ形で書く(プロンプトの Current view) ──

export const toItem = (
  column: string,
  op: GridAskOp,
  extra: { value?: string | undefined; values?: string[] | undefined; to?: string | undefined } = {},
): GridAskFilter => ({
  column,
  op,
  value: extra.value ?? null,
  values: extra.values ?? null,
  to: extra.to ?? null,
});

export const numberConditionToItems = (key: string, parsed: ParsedNumberFilter): GridAskFilter[] => {
  switch (parsed.mode) {
    case 'comparison':
      return [toItem(key, parsed.operator, { value: String(parsed.value) })];
    case 'range':
      return [toItem(key, 'between', { value: String(parsed.min), to: String(parsed.max) })];
    default:
      return [toItem(key, parsed.mode)];
  }
};

export const textConditionToItems = (key: string, parsed: ParsedTextFilter): GridAskFilter[] =>
  parsed.mode === 'blank' || parsed.mode === 'notBlank'
    ? [toItem(key, parsed.mode)]
    : [toItem(key, parsed.mode, { value: parsed.value })];

export const dateConditionToItems = (key: string, parsed: ParsedDateFilter): GridAskFilter[] => {
  switch (parsed.mode) {
    case 'range':
      return [toItem(key, 'between', { value: parsed.from, to: parsed.to })];
    case 'preset':
      return [toItem(key, 'preset', { value: parsed.preset })];
    case 'blank':
    case 'notBlank':
      return [toItem(key, parsed.mode)];
    default:
      return [toItem(key, parsed.mode, { value: parsed.value })];
  }
};

// 今の選択が長いときは先頭の VIEW_VALUES_LIMIT 件だけを書き、残りの件数を more に書きます。
export const setToItems = (
  key: string,
  set: { mode?: 'include' | 'exclude' | undefined; values: string[] } | null,
): GridAskFilter[] => {
  if (!set) {
    return [];
  }
  const item: GridAskFilter & { more?: number | undefined } = toItem(key, set.mode === 'exclude' ? 'notIn' : 'in', {
    values: set.values.slice(0, VIEW_VALUES_LIMIT),
  });
  if (set.values.length > VIEW_VALUES_LIMIT) {
    item.more = set.values.length - VIEW_VALUES_LIMIT;
  }
  return [item];
};

export const filterValueToItems = (key: string, value: ColumnFilterValue): GridAskFilter[] => {
  switch (value.kind) {
    case 'text':
    case 'date':
      return [toItem(key, 'contains', { value: value.value })];
    case 'select':
      return [toItem(key, 'equals', { value: value.value })];
    case 'set':
      return setToItems(key, value);
    case 'number':
      return value.parsed ? numberConditionToItems(key, value.parsed) : [];
    case 'numberSet':
      return [...(value.condition ? numberConditionToItems(key, value.condition) : []), ...setToItems(key, value.set)];
    case 'textSet':
      return [...(value.condition ? textConditionToItems(key, value.condition) : []), ...setToItems(key, value.set)];
    case 'dateSet':
      return [...(value.condition ? dateConditionToItems(key, value.condition) : []), ...setToItems(key, value.set)];
    case 'custom':
      return [];
  }
};

// 列メタから visible を外します(未指定 = 表示)。
const withoutVisible = (entry: GridColumnState): GridColumnState => {
  const next = { ...entry };
  delete next.visible;
  return next;
};

const hiddenKeysOf = (columns: GridColumnState[] | undefined): string[] =>
  (columns ?? []).filter((entry) => entry.visible === false).map((entry) => entry.key);

// ── 頼みの組み立て ──

// 追加(1.14.0 / エージェントの道具): 条件の書き方の決まり(system の文の真ん中。エージェントの道具 set_view の説明にも使う)。
export const gridAskViewRules: readonly string[] = [
  '- Use only the listed columns (by key) and, for each column, only its listed ops. A column without ops cannot be filtered.',
  '- A filter is {column, op, value, values, to}. Comparison ops (=, !=, >, >=, <, <=) and contains, equals, startsWith, endsWith, onOrAfter, onOrBefore, notEquals use "value". "between" uses "value" (from) and "to"; both ends are included. "in" (show only these values) and "notIn" (hide these values) use "values"; pick from the column\'s listed values when it has them (a list ending in "more (not listed)" is cut short). "" in values stands for blank cells. "preset" puts one of the column\'s preset ids in "value". blank, notBlank and clear use none of them. Unused fields are null.',
  '- "values" is always the whole list after the change: in refine mode, repeat the current values you keep. A current list with "more": N shows only part of its values; in refine mode the rest stay while the column keeps the same op (in or notIn). To replace such a list, put op "clear" for the column before the new in or notIn.',
  '- Write numbers as plain digits without units or separators (for example "10000"), and dates as YYYY-MM-DD, except in columns of type "date written as text", where value is text to find as the cells write it.',
  '- Read amounts by their meaning: 「X しない」「X 未満」「X を切る」「under X」 are < X; 「X 以下」 is <= X; 「X 以上」 is >= X; 「X を超える」「X より多い」「over X」 are > X. Use != only for "not equal to" (〜ではない, 〜以外).',
  '- Use at most one filter per column, except that a column whose ops include in/notIn may have one in/notIn and one other op.',
  '- mode "replace" starts from an empty view (no filters, sort or search; hidden columns stay). mode "refine" keeps the current view and changes only what the request mentions; op "clear" removes a column\'s filter. Use refine only when the request clearly builds on what is shown now (for example: also, too, さらに, それと, そのうえで, その中で, 〜も). A request that describes on its own the rows it wants uses replace, even when it is short.',
  '- sort lists columns in priority order; null keeps the current sort in refine mode. search is a word to find in any column; use it only when no column fits. In refine mode null keeps the current search; "" clears it.',
];

/**
 * ask の system に渡す文です(いつも同じ文)。`createGridAskRequest` の結果の `system` と同じです。
 */
export const gridAskSystemPrompt = [
  'You set how a data table is viewed, from one request by its user. You choose filters (which rows to show), the sort order, a quick text search and hidden columns. You never see or change the data.',
  ...gridAskViewRules,
  '- Change filters, the sort, the search and hidden columns only when the prompt says it is allowed. hide and show list column keys.',
  // 変更(2.2.0 / 本物の Claude の確かめ A-1): 見せない列(原価)で並べる頼みに、Haiku 5.5 が単価で代わりに並べた(知らせは
  //   出した)。列を作らないだけでなく、別の意味の列で代わりにしないことを足します。
  '- If any part of the request cannot be done with these columns and ops, do the rest and say briefly what you could not do in "unsupported", in the language of the request. Otherwise unsupported is null. Never invent a column, and never use a listed column for something it does not hold (a selling price is not a cost).',
].join('\n');

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const formatOptions = (options: AskOption[]): string => {
  const listed = options.slice(0, LISTED_OPTION_LIMIT).map((option) =>
    option.label && option.label !== option.value
      ? `${JSON.stringify(option.value)} (${option.label})`
      : JSON.stringify(option.value),
  );
  const rest = options.length - listed.length;
  return rest > 0 ? `${listed.join(', ')} and ${rest} more (not listed)` : listed.join(', ');
};

// 追加(2.6.0): 自前の絞り込み(customFilters)の決まりです。asText = 値を JSON の文字で書く(GridAskBar の頼み。どの AI の構造化出力でも
//   通る形にするため)。エージェントの道具は値の形を schema にそのまま書けるので false。
export const gridAskCustomFilterRule = (asText: boolean): string =>
  `customFilters sets the app's own column filters: each entry is {column, value}, with value ${asText ? 'as JSON text ' : ''}in the shape of that column (null removes the filter). Do not put those columns in filters. In replace mode a column you leave out is cleared; in refine mode it stays. [] when there is nothing to set.`;

// asText のときは値の形も書きます(道具では schema にある)。
/** AI が使えない自前の絞り込みの列の説明(/testing の findAiGaps もこの文で見分ける)。 */
export const CUSTOM_FILTER_USER_ONLY = 'the app has its own filter for this column; only the user can set it';

const describeCustomColumn = (custom: GridColumnAiFilter | null, asText: boolean): string => {
  if (custom === null) {
    return `no ops (${CUSTOM_FILTER_USER_ONLY}).`;
  }
  const description = custom.description?.trim();
  return (
    `the app's own filter, set with customFilters.${description ? ` ${description}` : ''}` +
    (asText ? ` value: ${JSON.stringify(toJsonSchema(custom.schema))}` : '')
  );
};

const describeColumnLine = <T extends object,>(column: AskColumn<T>, asText: boolean): string => {
  const head = `- ${column.key} ${JSON.stringify(column.title)}${column.hint ? ` (${column.hint})` : ''}`;
  if (column.custom !== undefined) {
    return `${head}: ${describeCustomColumn(column.custom, asText)}`;
  }
  if (column.filterType === null) {
    return `${head}: no ops.`;
  }
  let line = `${head}: ${TYPE_WORDS[column.filterType]}.`;
  // select の値 '' は「すべて」(条件なし)と同じなので並べません(選ばれても検査で捨てる)。
  const listed = column.filterType === 'select' ? column.options?.filter((option) => option.value !== '') : column.options;
  if (listed && listed.length > 0) {
    line += ` values: ${formatOptions(listed)}.`;
  }
  const ops = column.ops.map((op) =>
    op === 'preset'
      ? `preset (${column.presets.map((preset) => `${preset.id} = ${preset.label}`).join(', ')})`
      : op,
  );
  // 追加(2.6.0): filterFn のある列は、行を残すかをアプリが決めます(条件の意味が書いたとおりとは限らない)。
  return `${line} ops: ${ops.join(', ')}${column.column.filterFn ? '; the app decides what matches' : ''}`;
};

// 答えの形(JSON Schema)です。列の key だけが列定義で変わり、ほかはいつも同じです(構造化出力のスキーマの
//   キャッシュが効くように、条件の一覧は列ごとに絞らず全部を並べ、列ごとの制限はプロンプトと検査で守ります)。
//   列の key の enum は 4 か所に入るので、列が多い表では enum を外します(無い列は検査で捨てる)。
//   追加(1.14.0 / エージェントの道具): withUnsupported: false は unsupported の欄を外した形(道具の set_view。できなかったことは
//   エージェントが利用者へ直接言う)。
//   追加(2.6.0): customFilters は customFilters の欄 1 件の形(自前の絞り込みを AI が使える列があるときだけ。無い表の形は今までどおり)。
export const buildGridAskSchema = (
  keys: string[],
  withUnsupported = true,
  customFilter?: Record<string, unknown> | undefined,
): Record<string, unknown> => {
  const columnKey =
    keys.length > 0 && keys.length <= COLUMN_ENUM_LIMIT ? { type: 'string', enum: keys } : { type: 'string' };
  const nullableString = { anyOf: [{ type: 'string' }, { type: 'null' }] };
  return {
    type: 'object',
    additionalProperties: false,
    required: [
      'mode',
      'filters',
      ...(customFilter ? ['customFilters'] : []),
      'sort',
      'search',
      'hide',
      'show',
      ...(withUnsupported ? ['unsupported'] : []),
    ],
    properties: {
      mode: { type: 'string', enum: ['replace', 'refine'] },
      filters: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['column', 'op', 'value', 'values', 'to'],
          properties: {
            column: columnKey,
            op: { type: 'string', enum: [...ALL_OPS] },
            value: nullableString,
            values: { anyOf: [{ type: 'array', items: { type: 'string' } }, { type: 'null' }] },
            to: nullableString,
          },
        },
      },
      ...(customFilter ? { customFilters: { type: 'array', items: customFilter } } : {}),
      sort: {
        anyOf: [
          {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['column', 'direction'],
              properties: {
                column: columnKey,
                direction: { type: 'string', enum: ['asc', 'desc'] },
              },
            },
          },
          { type: 'null' },
        ],
      },
      search: nullableString,
      hide: { type: 'array', items: columnKey },
      show: { type: 'array', items: columnKey },
      ...(withUnsupported ? { unsupported: nullableString } : {}),
    },
  };
};

// 追加(1.14.0 / エージェントの道具): 頼みの文の部品(列の説明の行・許すこと・今の条件)。createGridAskRequest とエージェントの道具の
//   get_view が同じ書き方を使います。
export type GridAskPromptParts = {
  today: string;
  columnKeys: string[];
  columnLines: string[];
  permissions: string[];
  current: Record<string, unknown>;
  // 追加(2.6.0): customFilters で入れられる列のキー。
  customKeys: string[];
};

export const describeGridAskPromptParts = <T extends object,>(
  state: GridState,
  options: GridAskOptions<T>,
  ext?: GridAskExtension<T>,
): GridAskPromptParts => {
  const columns = resolveAskColumns(options, state, ext);
  const allowFilter = isAllowed(options.allowFilter, true);
  const allowSort = isAllowed(options.allowSort, true);
  const allowSearch = isAllowed(options.allowSearch, true);
  const allowColumnVisibility = isAllowed(options.allowColumnVisibility, false);
  const now = options.now ?? new Date();
  const visibleKeys = new Set(columns.map((column) => column.key));
  // AI が変えられる列(見せていて絞り込める列)の条件だけを書きます(ほかの条件は答えに関係なく残ります)。
  // 変更(1.17.0 / 2 つの条件): 2 つ目の条件か「含む」以外の文字の条件のある列も AI が変えない条件です(書かない = エージェントの
  //   道具の get_view では otherConditions に数える)。
  const filterableKeys = new Set(columns.filter((column) => column.filterType !== null).map((column) => column.key));

  const current: Record<string, unknown> = {};
  if (allowFilter) {
    current.filters = Object.entries(state.filters.columnFilters)
      .filter(([key, value]) => filterableKeys.has(key) && (ext !== undefined || !isAiFixedColumnFilter(value)))
      .flatMap(([key, value]) => (ext?.items ?? filterValueToItems)(key, value));
  }
  const customColumns = columns.filter((column) => column.custom);
  if (customColumns.length > 0) {
    const t = resolveGridAskLocaleText(options.localeText);
    current.customFilters = customColumns.flatMap((column) => {
      const value = ownValue(state.filters.columnFilters, column.key);
      // parse のある列は、条件の値の形が AI の書く形と違うことがあるので、画面の文字だけを見せます。
      return value?.kind === 'custom'
        ? [
            {
              column: column.key,
              ...(column.custom?.parse ? {} : { value: value.value }),
              text: describeCustomCondition(column, value, t),
            },
          ]
        : [];
    });
  }
  if (allowSort) {
    current.sort = state.sort
      .filter((entry) => visibleKeys.has(entry.columnKey))
      .map((entry) => ({ column: entry.columnKey, direction: entry.direction }));
  }
  if (allowSearch) {
    current.search = state.filters.globalText === '' ? null : state.filters.globalText;
  }
  if (allowColumnVisibility) {
    current.hidden = hiddenKeysOf(state.columns).filter((key) => visibleKeys.has(key));
  }

  return {
    today: `${formatDateKey(now)} (${WEEKDAYS[now.getDay()]})`,
    columnKeys: columns.map((column) => column.key),
    columnLines: columns.map((column) => describeColumnLine(column, ext === undefined)),
    permissions: [
      `Filters: ${allowFilter ? 'allowed (by each column\'s ops)' : 'not allowed'}.`,
      `Sort: ${allowSort ? 'allowed (any column above)' : 'not allowed'}.`,
      `Search: ${allowSearch ? 'allowed' : 'not allowed'}.`,
      `Hide or show columns: ${allowColumnVisibility ? 'allowed' : 'not allowed'}.`,
    ],
    current,
    customKeys: customColumns.map((column) => column.key),
  };
};

// 自前の条件を画面と同じ文字にします(列の filterValueFormatter。無ければ値の JSON = 中身が伝わるように)。
export const describeCustomCondition = <T extends object,>(
  column: Pick<AskColumn<T>, 'column'>,
  value: Extract<ColumnFilterValue, { kind: 'custom' }>,
  t: GridAskLocaleText,
): string =>
  column.column.filterValueFormatter || typeof value.value === 'string'
    ? describeColumnFilterValue(value, createColumnFilterDescribeOptions(column.column, t))
    : (JSON.stringify(value.value) ?? t.filterCustom);

/**
 * 利用者の文と今の状態(`getState()`)から、ask に渡す頼みを組み立てます。行のデータは入りません。
 */
export const createGridAskRequest = <T extends object,>(
  text: string,
  state: GridState,
  options: GridAskOptions<T>,
): GridAskRequest => {
  const parts = describeGridAskPromptParts(state, options);
  const prompt = [
    `Today: ${parts.today}`,
    'Columns:',
    ...parts.columnLines,
    ...parts.permissions,
    ...(parts.customKeys.length > 0 ? [gridAskCustomFilterRule(true)] : []),
    `Current view: ${JSON.stringify(parts.current)}`,
    `Request: ${text.trim()}`,
  ].join('\n');

  return {
    system: gridAskSystemPrompt,
    prompt,
    schema: buildGridAskSchema(
      parts.columnKeys,
      true,
      parts.customKeys.length > 0
        ? {
            type: 'object',
            additionalProperties: false,
            required: ['column', 'value'],
            properties: {
              column: { type: 'string', enum: parts.customKeys },
              value: { anyOf: [{ type: 'string' }, { type: 'null' }] },
            },
          }
        : undefined,
    ),
    text: text.trim(),
  };
};

// ── 答えの検査 ──

export type Built<V> = { value: V } | { error: string };

export const ok = <V,>(value: V): Built<V> => ({ value });
export const ng = <V,>(error: string): Built<V> => ({ error });

// 答えの値を文字列にします(数は文字列に。それ以外は '')。前後の空白はそのまま(選ぶ値は完全一致で比べるため)。
export const toRawText = (value: unknown): string => {
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  return '';
};

export const toText = (value: unknown): string => toRawText(value).trim();

const toNumber = (value: unknown): number | null => {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  return typeof value === 'string' && value.length <= TEXT_LIMIT ? parseNumberText(value) : null;
};

// 理由に引く答えの文字です(長い文字は省略。空は「(空)」)。
// 変更(英語対応): 文言(t)を受けます。quoted は囲み(「」)を付けたもの。
const quote = (value: unknown, t: GridAskLocaleText): string => {
  const text = toText(value);
  if (text === '') {
    return t.emptyText;
  }
  return text.length > QUOTE_LIMIT ? `${text.slice(0, QUOTE_LIMIT)}…` : text;
};

const quoted = (value: unknown, t: GridAskLocaleText): string => formatLocaleText(t.quote, { text: quote(value, t) });

const quoteList = (values: string[], t: GridAskLocaleText): string => {
  const head = values.slice(0, 5).map((value) => quoted(value, t)).join(t.quoteSeparator);
  return values.length > 5 ? formatLocaleText(t.andMore, { items: head, count: values.length - 5 }) : head;
};

const columnLabel = (value: unknown, t: GridAskLocaleText): string =>
  formatLocaleText(t.quote, { text: toText(value) === '' ? t.unnamed : quote(value, t) });

export const tooLongText = (t: GridAskLocaleText): string => formatLocaleText(t.textTooLong, { limit: TEXT_LIMIT });

// 追加(1.21.0 / 詳細フィルター): 今の状態の詳細フィルターを複製して残します(AI は詳細フィルターを変えない)。
// 追加(1.21.0 / 詳細フィルター): AI では変えずに残した条件の知らせ(詳細フィルターがあるとき。replace でも refine でも残す)。
//   変更(1.21.0 の実アプリの点検 AF4-04): 使えなかった部分(dropped)から分けました。
const keptNotes = (state: GridState, t: GridAskLocaleText): string[] =>
  state.filters.advancedFilter ? [t.advancedFilterKept] : [];

/**
 * チップをすべて外したときの文です(詳細フィルターが残っていればそのことも)。
 * 追加(2.0.0): 残した条件(`kept`)に列の条件(`conditionsKept`)も入るようになったので、詳細フィルターの有無は
 *   中身で見ます。列の条件はチップにも出ていて、チップをすべて外せば外れるので、ここでは数えません。
 *   React 版・Solid 版のバーで共有します。
 */
export const describeGridAskAllRemoved = (kept: readonly string[], t: GridAskLocaleText): string =>
  kept.includes(t.advancedFilterKept) ? t.allRemovedAdvancedFilter : t.allRemoved;

const withKeptAdvancedFilter = (state: GridState, filters: GridFilterState): GridFilterState =>
  state.filters.advancedFilter ? { ...filters, advancedFilter: cloneAdvancedFilter(state.filters.advancedFilter) } : filters;

// 列についての理由(「列の名前: 理由」)。
const columnReason = (title: string, reason: string, t: GridAskLocaleText): string =>
  formatLocaleText(t.columnReason, { column: title, reason });

export const buildNumberCondition = (
  op: GridAskOp,
  filter: Record<string, unknown>,
  t: GridAskLocaleText,
): Built<ParsedNumberFilter> => {
  if (op === 'blank' || op === 'notBlank') {
    return ok({ mode: op });
  }
  if (op === 'between') {
    const from = toNumber(filter.value);
    const to = toNumber(filter.to);
    if (from === null || to === null) {
      return ng(t.noNumberRange);
    }
    return ok({ mode: 'range', min: Math.min(from, to), max: Math.max(from, to) });
  }
  const value = toNumber(filter.value);
  if (value === null) {
    return ng(formatLocaleText(t.notNumber, { value: quoted(filter.value, t) }));
  }
  return ok({ mode: 'comparison', operator: op as ComparisonOp, value });
};

// 文字の条件は前後の空白を外します(フィルター画面と同じ)。長すぎる文字は切り詰めずに捨てます。
export const buildTextCondition = (
  op: GridAskOp,
  filter: Record<string, unknown>,
  t: GridAskLocaleText,
): Built<ParsedTextFilter> => {
  if (op === 'blank' || op === 'notBlank') {
    return ok({ mode: op });
  }
  const value = toText(filter.value);
  if (value === '') {
    return ng(t.noText);
  }
  if (value.length > TEXT_LIMIT) {
    return ng(tooLongText(t));
  }
  return ok({ mode: op as 'contains' | 'equals' | 'startsWith' | 'endsWith', value });
};

export const buildDateCondition = <T extends object,>(
  column: AskColumn<T>,
  op: GridAskOp,
  filter: Record<string, unknown>,
  t: GridAskLocaleText,
): Built<ParsedDateFilter> => {
  if (op === 'blank' || op === 'notBlank') {
    return ok({ mode: op });
  }
  if (op === 'preset') {
    const id = toText(filter.value);
    const preset = column.presets.find((entry) => entry.id === id || entry.label === id);
    return preset
      ? ok({ mode: 'preset', preset: preset.id })
      : ng(formatLocaleText(t.unknownPeriod, { value: quoted(filter.value, t) }));
  }
  if (op === 'between') {
    const from = toDateKey(toText(filter.value));
    const to = toDateKey(toText(filter.to));
    if (from === null || to === null) {
      return ng(t.noDateRange);
    }
    return ok(from <= to ? { mode: 'range', from, to } : { mode: 'range', from: to, to: from });
  }
  const value = toDateKey(toText(filter.value));
  if (value === null) {
    return ng(formatLocaleText(t.notDate, { value: quoted(filter.value, t) }));
  }
  return ok({ mode: op as 'onOrAfter' | 'onOrBefore' | 'equals' | 'notEquals', value });
};

// 候補から値を引きます(値 → 表示名 → 大文字小文字と前後の空白を無視、の順)。
export const matchOption = (options: AskOption[], text: string): string | null => {
  const byValue = options.find((option) => option.value === text);
  if (byValue) {
    return byValue.value;
  }
  const byLabel = options.find((option) => option.label === text);
  if (byLabel) {
    return byLabel.value;
  }
  const folded = text.trim().toLowerCase();
  const loose = options.find(
    (option) => option.value.trim().toLowerCase() === folded || option.label.trim().toLowerCase() === folded,
  );
  return loose ? loose.value : null;
};

type SetMode = 'include' | 'exclude';
type CompositeValue = Extract<ColumnFilterValue, { kind: 'numberSet' | 'textSet' | 'dateSet' }>;
type CompositeSide = 'condition' | 'set';

// 記述子の選択(set、または複合の選択側)です。
const setOf = (value: ColumnFilterValue | undefined): { mode: SetMode; values: string[] } | null => {
  if (value === undefined) {
    return null;
  }
  if (value.kind === 'set') {
    return { mode: value.mode === 'exclude' ? 'exclude' : 'include', values: value.values };
  }
  if ((value.kind === 'numberSet' || value.kind === 'textSet' || value.kind === 'dateSet') && value.set) {
    return { mode: value.set.mode === 'exclude' ? 'exclude' : 'include', values: value.set.values };
  }
  return null;
};

// 1 列の条件を組み立てるときの手がかりです。original は答えを当てる前のその列の条件(言い直しを見分ける)、
//   base は始めにする記述子(同じ答えで先に決めた値、refine では今の値)、fixed はその列で同じ答えの中で
//   もう決めた側です(複合列の条件と選択は 1 つずつ。今の値の側は上書きします)。cleared は同じ答えの中で
//   先にその列を clear したかどうかです(今の選択を入れ替える印)。
export type BuildContext = {
  original: ColumnFilterValue | undefined;
  base: ColumnFilterValue | undefined;
  fixed: ReadonlySet<CompositeSide>;
  refine: boolean;
  cleared: boolean;
  dropped: string[];
  // 追加(英語対応): 文言。
  t: GridAskLocaleText;
};

// in / notIn の値を選びます。今の選択にある値は書かれたまま使います(言い直しで '100.00' を '100' に
//   変えない)。'' は空白のセルです。ほかは候補から引くか(候補のある列)、列の種類で揃えます
//   (dateSet は日付キー、numberSet は数を文字列にしたもの。数や日付でない値はそのまま)。
const pickValues = <T extends object,>(
  column: AskColumn<T>,
  raw: unknown,
  mode: SetMode,
  context: BuildContext,
): Built<string[]> => {
  const { t } = context;
  if (!Array.isArray(raw)) {
    return ng(t.noValues);
  }
  const current = setOf(context.original);
  const echoed = new Set(current?.values ?? []);
  if (raw.length > VALUES_LIMIT) {
    context.dropped.push(
      columnReason(column.title, formatLocaleText(t.tooManyValues, { limit: VALUES_LIMIT, count: raw.length - VALUES_LIMIT }), t),
    );
  }
  const picked = new Set<string>();
  const unknown: string[] = [];
  let unreadable = 0;
  let tooLong = 0;
  for (const item of raw.slice(0, VALUES_LIMIT)) {
    if (typeof item !== 'string' && !(typeof item === 'number' && Number.isFinite(item))) {
      unreadable += 1;
      continue;
    }
    const text = toRawText(item);
    if (echoed.has(text)) {
      picked.add(text);
      continue;
    }
    const trimmed = text.trim();
    if (trimmed.length > VALUE_TEXT_LIMIT) {
      tooLong += 1;
      continue;
    }
    let value: string | null = trimmed;
    if (trimmed === '' || echoed.has(trimmed)) {
      value = trimmed;
    } else if (column.options) {
      value = matchOption(column.options, text);
    } else if (column.filterType === 'dateSet') {
      value = toDateKey(trimmed) ?? trimmed;
    } else if (column.filterType === 'numberSet') {
      // '1,000' / '１０００' / '1000.0' も同じ数のキーにします(比べる条件と同じく parseNumberText で読む)。
      const number = parseNumberText(trimmed);
      value = number === null ? trimmed : String(number);
    }
    if (value === null) {
      unknown.push(text);
    } else {
      picked.add(value);
    }
  }
  if (unknown.length > 0) {
    context.dropped.push(columnReason(column.title, formatLocaleText(t.notInOptions, { values: quoteList(unknown, t) }), t));
  }
  if (tooLong > 0) {
    context.dropped.push(
      columnReason(column.title, formatLocaleText(t.valuesTooLong, { limit: VALUE_TEXT_LIMIT, count: tooLong }), t),
    );
  }
  if (unreadable > 0) {
    context.dropped.push(columnReason(column.title, formatLocaleText(t.unreadableValues, { count: unreadable }), t));
  }
  // AI が選んだ値が 1 つも無ければ使いません(下で見せていない残りだけが残る選択にしない)。
  if (picked.size === 0) {
    return ng(t.noSelectableValues);
  }
  if (current === null || current.mode !== mode) {
    return ok([...picked]);
  }
  // Current view に書かなかった今の選択の残りは、AI が見ていないので AI の答えでは消しません。同じ op のまま
  //   refine で書き直したとき、または replace でも見せた値を全部書いてきたとき(言い直し)に残します。同じ答えで
  //   先に clear した列は入れ替えなので残しません。
  if (current.values.length > VIEW_VALUES_LIMIT && !context.cleared) {
    const listed = current.values.slice(0, VIEW_VALUES_LIMIT);
    if (context.refine || listed.every((value) => picked.has(value))) {
      for (const value of current.values.slice(VIEW_VALUES_LIMIT)) {
        picked.add(value);
      }
    }
  }
  // 並びだけが違う言い直しは今の選択のまま(変わっていないのに変わったことにしない)。
  if (picked.size === current.values.length && current.values.every((value) => picked.has(value))) {
    return ok([...current.values]);
  }
  return ok([...picked]);
};

const buildFilterValue = <T extends object,>(
  column: AskColumn<T>,
  op: GridAskOp,
  filter: Record<string, unknown>,
  context: BuildContext,
): Built<ColumnFilterValue> => {
  const filterType = column.filterType as AskFilterType;
  const { original, t } = context;
  switch (filterType) {
    case 'text':
    case 'date': {
      const value = toText(filter.value);
      if (value === '') {
        return ng(t.noText);
      }
      // 前後の空白だけが違う言い直しは今の値のまま(グリッドも前後の空白を外して比べる)。
      if ((original?.kind === 'text' || original?.kind === 'date') && original.kind === filterType && original.value.trim() === value) {
        return ok({ kind: filterType, value: original.value });
      }
      return value.length > TEXT_LIMIT ? ng(tooLongText(t)) : ok({ kind: filterType, value });
    }
    case 'select': {
      const text = toRawText(filter.value);
      if (text.trim() === '') {
        return ng(t.noValues);
      }
      if (original?.kind === 'select' && (original.value === text || original.value === text.trim())) {
        return ok({ kind: 'select', value: original.value });
      }
      const value = column.options ? matchOption(column.options, text) : text.trim();
      if (value === null) {
        return ng(formatLocaleText(t.notAnOption, { value: quoted(text, t) }));
      }
      // '' は「すべて」(条件なし)と同じなので選べません。
      if (value === '') {
        return ng(formatLocaleText(t.cannotFilterBy, { value: quoted(text, t) }));
      }
      return value.length > VALUE_TEXT_LIMIT
        ? ng(formatLocaleText(t.valueTooLong, { limit: VALUE_TEXT_LIMIT }))
        : ok({ kind: 'select', value });
    }
    case 'set': {
      const mode: SetMode = op === 'notIn' ? 'exclude' : 'include';
      const picked = pickValues(column, filter.values, mode, context);
      return 'error' in picked ? picked : ok({ kind: 'set', mode, values: picked.value });
    }
    case 'number': {
      const parsed = buildNumberCondition(op, filter, t);
      if ('error' in parsed) {
        return parsed;
      }
      // 同じ条件の言い直しは、利用者が打った書き方(raw)のまま残します。
      if (original?.kind === 'number' && isSameColumnFilterValue({ kind: 'number', raw: original.raw, parsed: parsed.value }, original)) {
        return ok(cloneColumnFilterValue(original));
      }
      // 変更(1.0.2 / D-03): raw はバーの文言(localeText)で作ります(グリッドの操作で作る raw と同じ言語に)。
      return ok({ kind: 'number', raw: formatParsedNumberFilter(parsed.value, String, t), parsed: parsed.value });
    }
    default: {
      // 条件 AND 選択の複合です。同じ答えの中で同じ列に条件と選択が 1 つずつ来たら合わせます。refine で
      //   片方だけ来たときは、今の記述子のもう片方を残します(「さらに 0 は除いて」で「10 以下」を消さない)。
      const base = context.base;
      const next: CompositeValue =
        base && base.kind === filterType
          ? (cloneColumnFilterValue(base) as CompositeValue)
          : ({ kind: filterType, condition: null, set: null } as CompositeValue);
      if (op === 'in' || op === 'notIn') {
        if (context.fixed.has('set')) {
          return ng(t.oneSelection);
        }
        const mode: SetMode = op === 'notIn' ? 'exclude' : 'include';
        const picked = pickValues(column, filter.values, mode, context);
        if ('error' in picked) {
          return picked;
        }
        next.set = { mode, values: picked.value };
        return ok(next);
      }
      if (context.fixed.has('condition')) {
        return ng(t.oneCondition);
      }
      if (next.kind === 'numberSet') {
        const parsed = buildNumberCondition(op, filter, t);
        if ('error' in parsed) {
          return parsed;
        }
        next.condition = parsed.value;
      } else if (next.kind === 'textSet') {
        const parsed = buildTextCondition(op, filter, t);
        if ('error' in parsed) {
          return parsed;
        }
        next.condition = parsed.value;
      } else {
        const parsed = buildDateCondition(column, op, filter, t);
        if ('error' in parsed) {
          return parsed;
        }
        next.condition = parsed.value;
      }
      return ok(next);
    }
  }
};

// 答えが文字列なら JSON として読みます(```json の囲みや前後の文は外します)。
const parseAnswer = (answer: unknown): unknown => {
  if (typeof answer !== 'string') {
    return answer;
  }
  const body = answer.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    return JSON.parse(body);
  } catch {
    const start = body.indexOf('{');
    const end = body.lastIndexOf('}');
    if (start < 0 || end <= start) {
      return undefined;
    }
    try {
      return JSON.parse(body.slice(start, end + 1));
    } catch {
      return undefined;
    }
  }
};

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

// 追加(2.6.0): 自前の条件 1 つを、列のスキーマと parse で条件の値にします。asText = 値は JSON の文字で来る(GridAskBar の答え。
//   引用符の無いただの文字もあるので、JSON として合わなければ文字のままでも試す)。
const readCustomFilter = (filter: GridColumnAiFilter, raw: unknown, asText: boolean, t: GridAskLocaleText): Built<unknown> => {
  const candidates: unknown[] = [raw];
  if (asText && typeof raw === 'string') {
    try {
      candidates.unshift(JSON.parse(raw));
    } catch {
      // JSON でない文字は、そのまま文字の値として読みます。
    }
  }
  let error = '';
  for (const candidate of candidates) {
    const read: SchemaReadResult | Promise<SchemaReadResult> = readWithSchema(filter.schema, candidate, 'value');
    // 答えの読み取りは同期なので、非同期の検査のスキーマは使えません。
    if (read instanceof Promise) {
      return ng(formatLocaleText(t.customFilterInvalid, { message: 'async schema' }));
    }
    if ('error' in read) {
      error ||= read.error;
      continue;
    }
    try {
      return ok(filter.parse ? filter.parse(read.value) : read.value);
    } catch (caught) {
      error = caught instanceof Error ? caught.message : String(caught);
    }
  }
  return ng(formatLocaleText(t.customFilterInvalid, { message: error }));
};

const readDirection = (value: unknown): 'asc' | 'desc' | null => {
  const text = toText(value).toLowerCase();
  if (text === 'asc' || text === 'ascending') {
    return 'asc';
  }
  return text === 'desc' || text === 'descending' ? 'desc' : null;
};

// AI に見せていない列の並びは残します(Current view に出していないので AI は書けません)。AI の並びが今の並び
//   (見せた列の分)と同じなら今の並びのまま、変わったときは AI の並びの後ろに足します(頼まれた並びを先にする)。
const withKeptSort = (
  next: GridSortEntry[],
  current: readonly GridSortEntry[],
  isAskable: (key: string) => boolean,
): GridSortEntry[] => {
  const shown = current.filter((entry) => isAskable(entry.columnKey));
  if (isSameSortState(next, shown)) {
    return current.map((entry) => ({ ...entry }));
  }
  return [...next, ...current.filter((entry) => !isAskable(entry.columnKey)).map((entry) => ({ ...entry }))];
};

const limitDropped = (dropped: string[], t: GridAskLocaleText): string[] =>
  dropped.length > DROPPED_LIMIT
    ? [...dropped.slice(0, DROPPED_LIMIT - 1), formatLocaleText(t.moreReasons, { count: dropped.length - DROPPED_LIMIT + 1 })]
    : dropped;

/**
 * ask の答えを検査して、反映する状態へ変えます。`state` は頼みを組み立てたときと同じ今の状態(`getState()`)です。
 * 無い列・その列で使えない条件・候補に無い値は捨て、`dropped` に理由を入れます。
 */
export const readGridAskAnswer = <T extends object,>(answer: unknown, state: GridState, options: GridAskOptions<T>): GridAskResult =>
  readGridAskAnswerWith(answer, state, options);

// 変更(2.2.0 の types:check): 差し込み口 ext を受ける本体は別の名前にし、core の入口からは出しません(公開の readGridAskAnswer の
//   型に内部の GridAskExtension が出ると、推論した型を export するライブラリの d.ts が core の internal のパスを指すため)。
//   エージェントの道具(gridAgentTools)だけがこちらを使います。
export const readGridAskAnswerWith = <T extends object,>(
  answer: unknown,
  state: GridState,
  options: GridAskOptions<T>,
  ext?: GridAskExtension<T>,
): GridAskResult => {
  const t = resolveGridAskLocaleText(options.localeText);
  const parsed = parseAnswer(answer);
  if (parsed === undefined) {
    return { ok: false, message: t.readError };
  }
  // 表への指示に見えない答え(サーバーのエラーの { error } など)と mode が違う答えは、表を変えずに読めなかった
  //   ことにします(replace として読むと、表の条件が全部消えるため)。mode が無いだけなら replace、filters が
  //   無いだけ(並びだけを返した答えなど)なら条件なしとして読みます。
  const source = asRecord(parsed);
  const mode = source?.mode;
  const filtersField = source?.filters;
  if (
    !source ||
    (mode !== undefined && mode !== 'replace' && mode !== 'refine') ||
    (filtersField !== undefined && !Array.isArray(filtersField)) ||
    (filtersField === undefined && mode === undefined)
  ) {
    return { ok: false, message: t.shapeError };
  }
  const rawFilters: unknown[] = Array.isArray(filtersField) ? filtersField : [];
  const rawCustomFilters: unknown[] = Array.isArray(source.customFilters) ? source.customFilters : [];
  const columns = resolveAskColumns(options, state, ext);
  const byKey = new Map(columns.map((column) => [column.key, column]));
  // 列は key で引き、無ければ見出し(同じ見出しが 1 列だけのとき)で引きます。
  const byTitle = new Map<string, AskColumn<T> | null>();
  for (const column of columns) {
    byTitle.set(column.title, byTitle.has(column.title) ? null : column);
  }
  const resolveColumn = (raw: unknown): AskColumn<T> | undefined => {
    const text = toText(raw);
    return byKey.get(text) ?? byTitle.get(text) ?? undefined;
  };
  const allowFilter = isAllowed(options.allowFilter, true);
  const allowSort = isAllowed(options.allowSort, true);
  const allowSearch = isAllowed(options.allowSearch, true);
  const allowColumnVisibility = isAllowed(options.allowColumnVisibility, false);
  const refine = mode === 'refine';
  const dropped: string[] = [];
  // 追加(1.0.2 / 2026-11-09 実アプリの総点検 I-06): 答えの中で使えた指示(条件・並び・検索・列の表示)があったか。replace で
  //   書いてきた指示がすべて使えなかったときは、表を空にせず今のままにします(下の判定)。
  let used = false;

  // replace は AI に見せた列の条件・並び・検索を空にしてから始めます。AI が変えられない条件(見せていない列の
  //   条件と並び、絞り込めない列 = custom などのフィルター)と、隠した列はそのままです。
  //   条件は Map で持ちます(列の key が '__proto__' でも普通のキーとして扱うため)。
  const columnFilters = new Map<string, ColumnFilterValue>();
  for (const [key, value] of Object.entries(state.filters.columnFilters)) {
    const column = byKey.get(key);
    if (refine || !column || (column.filterType === null && !column.custom) || (isAiFixedColumnFilter(value) && !ext)) {
      columnFilters.set(key, cloneColumnFilterValue(value));
    }
  }
  // 追加(1.17.0 / 2 つの条件): AI が変えない条件の列(2 つ目の条件か「含む」以外の文字の条件)。
  const fixedKeys = new Set(
    Object.entries(state.filters.columnFilters)
      .filter(([, value]) => !ext && isAiFixedColumnFilter(value))
      .map(([key]) => key),
  );
  // AI が変えようとして「フィルター画面で変えてください」と知らせた列(下の「残しました」を重ねて出さない)。
  const reportedFixed = new Set<string>();
  const isAskable = (key: string): boolean => byKey.has(key);
  let sort: GridSortEntry[] =
    refine || !allowSort ? state.sort.map((entry) => ({ ...entry })) : withKeptSort([], state.sort, isAskable);
  let globalText = refine || !allowSearch ? state.filters.globalText : '';

  if (!allowFilter) {
    if (rawFilters.length > 0 || rawCustomFilters.length > 0) {
      dropped.push(t.filtersLocked);
    }
  } else {
    const touched = new Set<string>();
    // 同じ答えの中で clear した列です(今の選択を入れ替える印。pickValues が見せていない残りを足さない)。
    const cleared = new Set<string>();
    // 複合列で、同じ答えの中でもう決めた側(条件 / 選択)です。
    const fixedSides = new Map<string, Set<CompositeSide>>();
    let unreadableFilters = 0;
    for (const rawFilter of rawFilters) {
      const filter = asRecord(rawFilter);
      if (!filter) {
        unreadableFilters += 1;
        continue;
      }
      const column = resolveColumn(filter.column);
      if (!column) {
        dropped.push(formatLocaleText(t.noSuchColumn, { column: columnLabel(filter.column, t) }));
        continue;
      }
      const opText = typeof filter.op === 'string' ? filter.op.trim() : '';
      if (column.filterType === null && !(column.custom && opText === 'clear')) {
        // 自前の絞り込みの列は customFilters で。道具の返事は AI が読むので、欄の名前で書きます。
        dropped.push(columnReason(column.title, column.custom && ext ? 'Set this column with customFilters.' : t.notFilterable, t));
        continue;
      }
      if (fixedKeys.has(column.key)) {
        if (!reportedFixed.has(column.key)) {
          dropped.push(columnReason(column.title, t.conditionsFixed, t));
          reportedFixed.add(column.key);
        }
        continue;
      }
      if (opText === '') {
        dropped.push(columnReason(column.title, t.noOperator, t));
        continue;
      }
      const op = opText as GridAskOp;
      if (!column.ops.includes(op) && column.filterType !== null) {
        // 条件の名前は自分のキーだけを引きます('toString' などで prototype の値を出さない)。
        const opLabel = Object.prototype.hasOwnProperty.call(t.operatorLabels, op) ? t.operatorLabels[op] : quote(filter.op, t);
        dropped.push(
          columnReason(column.title, formatLocaleText(t.operatorUnavailable, { operator: formatLocaleText(t.quote, { text: opLabel }) }), t),
        );
        continue;
      }
      if (op === 'clear') {
        columnFilters.delete(column.key);
        touched.delete(column.key);
        fixedSides.delete(column.key);
        cleared.add(column.key);
        used = true;
        continue;
      }
      const isComposite =
        column.filterType === 'numberSet' || column.filterType === 'textSet' || column.filterType === 'dateSet';
      // replace では AI に見せた列の今の条件を消してあるので、base は同じ答えで先に決めた値だけになります。
      // 変更(2.2.0): 同じ列への 2 つ目の書き込みの判定(1 つの列に条件は 1 つ)は fallback の中へ(差し込み口が 2 つ目の条件に使う)。
      const repeated = touched.has(column.key) && !isComposite;
      const sides = fixedSides.get(column.key) ?? new Set<CompositeSide>();
      const context: BuildContext = {
        original: ownValue(state.filters.columnFilters, column.key),
        base: columnFilters.get(column.key),
        fixed: sides,
        refine,
        cleared: cleared.has(column.key),
        dropped,
        t,
      };
      const fallback = (): Built<ColumnFilterValue> =>
        repeated ? ng(t.oneCondition) : buildFilterValue(column, op, filter, context);
      const built = ext ? ext.build(column, op, filter, context, repeated, fallback) : fallback();
      if ('error' in built) {
        dropped.push(columnReason(column.title, built.error, t));
        continue;
      }
      columnFilters.set(column.key, built.value);
      touched.add(column.key);
      used = true;
      if (isComposite) {
        sides.add(op === 'in' || op === 'notIn' ? 'set' : 'condition');
        fixedSides.set(column.key, sides);
      }
    }
    // 追加(2.6.0): アプリの自前の絞り込み。
    for (const rawFilter of rawCustomFilters) {
      const filter = asRecord(rawFilter);
      if (!filter) {
        unreadableFilters += 1;
        continue;
      }
      const column = resolveColumn(filter.column);
      if (!column?.custom) {
        dropped.push(
          column
            ? columnReason(column.title, t.notFilterable, t)
            : formatLocaleText(t.noSuchColumn, { column: columnLabel(filter.column, t) }),
        );
        continue;
      }
      const built: Built<unknown> =
        filter.value === null || filter.value === undefined
          ? ok(null)
          : readCustomFilter(column.custom, filter.value, ext === undefined, t);
      if ('error' in built) {
        dropped.push(columnReason(column.title, built.error, t));
        continue;
      }
      if (isEmptyCustomFilterValue(built.value)) {
        columnFilters.delete(column.key);
      } else {
        columnFilters.set(column.key, { kind: 'custom', value: built.value });
      }
      used = true;
    }
    if (unreadableFilters > 0) {
      dropped.push(formatLocaleText(t.unreadableFilters, { count: unreadableFilters }));
    }
  }

  // 変更(1.0.2 / 2026-11-09 実アプリの総点検 I-08): 配列でない並び(`sort: "amount"` など)は黙って捨てずに「使えなかった
  //   部分」に出します(検索の文字と同じ。null は「今のまま」)。
  if (source.sort !== undefined && source.sort !== null && !Array.isArray(source.sort)) {
    dropped.push(t.sortUnreadable);
  } else if (Array.isArray(source.sort)) {
    if (!allowSort) {
      if (source.sort.length > 0) {
        dropped.push(t.sortLocked);
      }
    } else {
      const nextSort: GridSortEntry[] = [];
      for (const rawEntry of source.sort) {
        const entry = asRecord(rawEntry);
        const column = entry ? resolveColumn(entry.column) : undefined;
        if (!entry || !column) {
          dropped.push(formatLocaleText(t.sortNoSuchColumn, { column: columnLabel(entry?.column, t) }));
          continue;
        }
        const direction = readDirection(entry.direction);
        if (direction === null) {
          dropped.push(formatLocaleText(t.sortBadDirection, { column: column.title, direction: quoted(entry.direction, t) }));
          continue;
        }
        if (!nextSort.some((item) => item.columnKey === column.key)) {
          nextSort.push({ columnKey: column.key, direction });
        }
      }
      // refine で並びを書いてきたのに 1 つも使えなかったときは、null と同じく今の並びのままにします(捨てた
      //   理由は上で出しています。並びを消したいときの [] とは分けます)。
      if (!(refine && source.sort.length > 0 && nextSort.length === 0)) {
        sort = withKeptSort(nextSort, state.sort, isAskable);
      }
      if (nextSort.length > 0) {
        used = true;
      }
    }
  }

  if (source.search !== undefined && source.search !== null && typeof source.search !== 'string') {
    dropped.push(t.searchUnreadable);
  } else if (typeof source.search === 'string') {
    const search = source.search.trim();
    const currentSearch = state.filters.globalText;
    if (!allowSearch) {
      // 空は replace の「空から始める」どおりに返しただけなので知らせません(検索はそのまま)。
      if (search !== '' && search !== currentSearch.trim()) {
        dropped.push(t.searchLocked);
      }
    } else if (search !== '' && search === currentSearch.trim()) {
      // 前後の空白だけが違う言い直しは今の文字のまま。
      globalText = currentSearch;
      used = true;
    } else if (search.length > TEXT_LIMIT) {
      dropped.push(formatLocaleText(t.searchTooLong, { limit: TEXT_LIMIT }));
    } else {
      globalText = search;
      used = used || search !== '';
    }
  }

  let nextColumns = state.columns?.map((entry) => ({ ...entry }));
  const hide = Array.isArray(source.hide) ? source.hide.filter((key) => toText(key) !== '') : [];
  const show = Array.isArray(source.show) ? source.show.filter((key) => toText(key) !== '') : [];
  // 変更(1.0.2 / I-08): 配列でない hide / show(`hide: "memo"` など)も読めない指定として数えます(null は「指定なし」)。
  const unreadableList = (raw: unknown, readable: unknown[]): number =>
    Array.isArray(raw) ? raw.length - readable.length : raw !== undefined && raw !== null ? 1 : 0;
  const unreadableKeys = unreadableList(source.hide, hide) + unreadableList(source.show, show);
  if (unreadableKeys > 0) {
    dropped.push(formatLocaleText(t.unreadableColumns, { count: unreadableKeys }));
  }
  if (hide.length > 0 || show.length > 0) {
    if (!allowColumnVisibility || !nextColumns) {
      dropped.push(t.columnsLocked);
    } else {
      const present = new Set(nextColumns.map((entry) => entry.key));
      const showSet = new Set<string>();
      const hideSet = new Set<string>();
      for (const [list, target] of [[show, showSet], [hide, hideSet]] as const) {
        for (const raw of list) {
          const column = resolveColumn(raw);
          if (column && present.has(column.key)) {
            target.add(column.key);
          } else {
            dropped.push(formatLocaleText(t.noSuchColumn, { column: columnLabel(raw, t) }));
          }
        }
      }
      const applied = nextColumns.map((entry) => {
        if (hideSet.has(entry.key)) {
          return { ...entry, visible: false };
        }
        if (showSet.has(entry.key) && entry.visible === false) {
          return withoutVisible(entry);
        }
        return entry;
      });
      if (applied.length > 0 && applied.every((entry) => entry.visible === false)) {
        dropped.push(t.cannotHideAll);
      } else {
        nextColumns = applied;
        used = used || hideSet.size > 0 || showSet.size > 0;
      }
    }
  }

  const unsupported =
    typeof source.unsupported === 'string' && source.unsupported.trim() !== ''
      ? source.unsupported.trim().slice(0, UNSUPPORTED_LIMIT)
      : null;
  // 追加(1.0.2 / 2026-11-09 実アプリの総点検 I-06): replace で条件・並び・検索・列の表示を書いてきたのに、どれも使えなかった
  //   (すべて「使えなかった部分」へ回った)ときは、表を空にせず今のままにします(「変える条件はありませんでした」)。これまでは
  //   今の条件が消えて全件になっていました。何も書かずに空を返した答え(「全部見せて」)はこれまでどおり空にします。
  //   読めない形で書いてきたもの(`sort: "amount"` など)も「書いてきた」に数えます。
  //   変更(レビュー QB-6): 何も書かずに「できなかった」(unsupported)だけを返した答え(「天気は?」に AI が断った)も今のままに
  //   します(空にすると全件になっていた)。何も書かず unsupported も無い答え(「全部見せて」)はこれまでどおり空にします。
  const hasContent = (value: unknown): boolean =>
    value !== undefined &&
    value !== null &&
    !(Array.isArray(value) && value.length === 0) &&
    !(typeof value === 'string' && value.trim() === '');
  const attempted =
    rawFilters.length > 0 ||
    rawCustomFilters.length > 0 ||
    hasContent(source.sort) ||
    hasContent(source.search) ||
    hasContent(source.hide) ||
    hasContent(source.show);
  if (!refine && !used && (attempted ? dropped.length > 0 : unsupported !== null)) {
    return {
      ok: true,
      state: {
        version: state.version,
        columnWidths: { ...state.columnWidths },
        filters: withKeptAdvancedFilter(state, {
          globalText: state.filters.globalText,
          columnFilters: Object.fromEntries(
            Object.entries(state.filters.columnFilters).map(([key, value]) => [key, cloneColumnFilterValue(value)]),
          ),
        }),
        sort: state.sort.map((entry) => ({ ...entry })),
        columns: state.columns?.map((entry) => ({ ...entry })),
      },
      changed: false,
      dropped: limitDropped(dropped, t),
      kept: keptNotes(state, t),
      unsupported,
    };
  }
  // 追加(1.17.0 の実アプリの点検 HF4-03): replace で今の条件を入れ替えるときに、AI が変えない条件の列(2 つの条件など)を
  //   残したら知らせます(「全部見せて」でもその列の絞り込みが黙って残り、なぜ件数が減っているか分からなかった)。
  // 変更(2.0.0): 使えなかった部分(dropped)ではなく、残した条件(kept。詳細フィルターと同じ = 1.21.0 の AF4-04)に入れます。
  const keptColumns: string[] = [];
  if (!refine && allowFilter) {
    for (const key of fixedKeys) {
      const column = byKey.get(key);
      if (column !== undefined && !reportedFixed.has(key)) {
        keptColumns.push(columnReason(column.title, t.conditionsKept, t));
      }
    }
    // 追加(2.6.0): AI が変えられない自前の条件(ai.filter の無い列)も、残したことを中身つきで知らせます(黙って残っていた)。
    for (const column of columns) {
      const value = ownValue(state.filters.columnFilters, column.key);
      if (column.custom === null && value?.kind === 'custom') {
        keptColumns.push(
          columnReason(column.title, formatLocaleText(t.customFilterKept, { condition: describeCustomCondition(column, value, t) }), t),
        );
      }
    }
  }
  const nextState: GridState = {
    version: state.version,
    columnWidths: { ...state.columnWidths },
    filters: withKeptAdvancedFilter(state, { globalText, columnFilters: Object.fromEntries(columnFilters) }),
    sort,
    columns: nextColumns,
  };
  return {
    ok: true,
    state: nextState,
    changed: !isSameGridAskView(nextState, state),
    dropped: limitDropped(dropped, t),
    kept: [...keptColumns, ...keptNotes(state, t)],
    unsupported,
  };
};

// ── 見え方の比べ方とチップ ──

const sameHidden = (a: GridColumnState[] | undefined, b: GridColumnState[] | undefined): boolean => {
  const left = hiddenKeysOf(a).sort();
  const right = hiddenKeysOf(b).sort();
  return left.length === right.length && left.every((key, index) => key === right[index]);
};

/**
 * 2 つの状態の「見え方」(フィルター / 並び / 検索 / 隠した列)が同じかを返します(列幅・列の順番・固定は見ません)。
 * 反映したあとに表が手で変えられたか(元に戻してよいか)の判定に使います。
 */
export const isSameGridAskView = (a: GridState, b: GridState): boolean =>
  isSameFilterState(a.filters, b.filters) && isSameSortState(a.sort, b.sort) && sameHidden(a.columns, b.columns);

/**
 * 隠した列が 2 つの状態で違うかを返します。違うときだけ applyState に columns を渡します
 * (同じなら列定義を onColumnsChange で書き直さないため)。
 */
export const isGridAskColumnsChanged = (a: GridState, b: GridState): boolean => !sameHidden(a.columns, b.columns);

/**
 * 状態の見え方をチップ用の一覧にします(フィルター → 並び → 検索 → 隠した列の順)。
 * 隠した列は allowColumnVisibility のときだけ出します。
 */
export const describeGridAskView = <T extends object,>(state: GridState, options: GridAskOptions<T>): GridAskItem[] => {
  const t = resolveGridAskLocaleText(options.localeText);
  const byKey = new Map(options.columns.map((column) => [column.key, column]));
  const titleOf = (key: string): string => byKey.get(key)?.title || key;
  const items: GridAskItem[] = [];
  for (const [key, value] of Object.entries(state.filters.columnFilters)) {
    const column = byKey.get(key);
    // 変更(dogfood DU-07): select / set の値はラベルで、数値の条件は列の valueFormatter で出します。
    items.push({
      id: `f:${key}`,
      label: titleOf(key),
      text: describeColumnFilterValue(value, column ? createColumnFilterDescribeOptions(column, t) : { texts: t }),
    });
  }
  for (const entry of state.sort) {
    items.push({
      id: `s:${entry.columnKey}`,
      label: t.itemSort,
      text: formatLocaleText(t.itemSortEntry, {
        column: titleOf(entry.columnKey),
        direction: entry.direction === 'desc' ? t.descending : t.ascending,
      }),
    });
  }
  if (state.filters.globalText !== '') {
    items.push({ id: 'q', label: t.itemSearch, text: formatLocaleText(t.quote, { text: state.filters.globalText }) });
  }
  if (isAllowed(options.allowColumnVisibility, false)) {
    for (const key of hiddenKeysOf(state.columns)) {
      items.push({ id: `h:${key}`, label: t.itemHidden, text: titleOf(key) });
    }
  }
  return items;
};

/**
 * チップ 1 件を外した状態を返します(id は describeGridAskView の id)。
 */
export const removeGridAskItem = (state: GridState, id: string): GridState => {
  const columnFilters = { ...state.filters.columnFilters };
  let { globalText } = state.filters;
  let sort = state.sort;
  let columns = state.columns;
  if (id.startsWith('f:')) {
    delete columnFilters[id.slice(2)];
  } else if (id.startsWith('s:')) {
    sort = sort.filter((entry) => entry.columnKey !== id.slice(2));
  } else if (id === 'q') {
    globalText = '';
  } else if (id.startsWith('h:')) {
    const key = id.slice(2);
    columns = columns?.map((entry) => (entry.key === key ? withoutVisible(entry) : entry));
  }
  return {
    ...state,
    filters: withKeptAdvancedFilter(state, { globalText, columnFilters }),
    sort: sort.map((entry) => ({ ...entry })),
    columns: columns?.map((entry) => ({ ...entry })),
  };
};