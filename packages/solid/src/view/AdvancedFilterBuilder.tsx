// 追加(1.21.0 / 詳細フィルター): ツールパネルの「フィルター」のタブの詳細フィルターの組み立ての画面です(後から読むかたまり。
//   機能 advancedFilter の AdvancedFilterSection が読んで描く)。React 版の view/AdvancedFilterBuilder.tsx と同じ DOM と class。
//   - 見本の選択 2: 2 段(一番外の条件とまとまり + まとまりの中の条件)。3 段目以上(applyState で入れたもの)は要約と × だけ。
//   - 見本の選択 4: 「適用」を押すまで表は変えない。下書きはシェルの置き場(core engine/advancedFilterDraftStore)に残る。
//   - 見本の選択 5: 「を含まない」「等しくない」「のどれでもない」は詳細フィルターだけ(列フィルターの画面には足さない)。
//   下書きの形と操作は core logic/advancedFilterDraft(React 版と同じ)。
//   - 条件とまとまりは id で追う(打つたびに下書きは新しいオブジェクトになるが、同じ id の行の要素は使い回す = 入力欄の
//     フォーカスと IME の変換中の文字を保つ)。
//   - select の値は候補を入れた後に書きます(条件の種類が変わると候補も変わるため。描いた後の effect で今の値と比べて書く)。
import { For, Show, createEffect, createMemo, createSignal, createUniqueId, untrack } from 'solid-js';
import type {
  ColumnFilterJoin,
  ColumnFilterUiType,
  GridAdvancedFilter,
  GridAdvancedFilterItem,
  GridColumn,
  GridLocaleTextTemplate,
} from '../model/gridTypes';
import {
  ADVANCED_FILTER_OPERATORS,
  EMPTY_ADVANCED_FILTER_DRAFT,
  addAdvancedFilterDraftCondition,
  addAdvancedFilterDraftGroup,
  advancedFilterOperatorArity,
  buildAdvancedFilterFromDraft,
  createAdvancedFilterDraftCondition,
  draftFromAdvancedFilter,
  isAdvancedFilterDraftConditionComplete,
  removeAdvancedFilterDraftItem,
  resolveAdvancedFilterValueKind,
  setAdvancedFilterDraftJoin,
  updateAdvancedFilterDraftCondition,
  type AdvancedFilterDraft,
  type AdvancedFilterDraftCondition,
  type AdvancedFilterDraftGroup,
  type AdvancedFilterDraftItem,
  type AdvancedFilterOperator,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/advancedFilterDraft';
import type { AdvancedFilterDraftStore } from '@ishibashi0112/spreadsheet-grid-core/internal/engine/advancedFilterDraftStore';
import {
  collectAdvancedFilterChoices,
  type AdvancedFilterChoices,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/advancedFilterChoices';
import { getCellValue } from '@ishibashi0112/spreadsheet-grid-core/internal/utils/permissions';
import { describeAdvancedFilter } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/advancedFilterSummary';
import { isSameAdvancedFilter } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/gridState';
import { formatLocaleText } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeText';
import type { PopupLocaleText } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextPopups';
import { usePopupLocaleText } from '../context/localeText';
import { createExternalStoreSignal } from '../primitives/externalStore';
import { createInputValue } from '../primitives/inputValue';

// 組み立ての画面で選べる列(絞り込める列。'auto' は決めた種類)。
export type AdvancedFilterBuilderColumn = {
  key: string;
  title: string;
  filterType: ColumnFilterUiType;
};

export type AdvancedFilterBuilderProps = {
  // 今の詳細フィルター(表に効いているもの)。
  applied: GridAdvancedFilter | null;
  store: AdvancedFilterDraftStore;
  columns: readonly AdvancedFilterBuilderColumn[];
  // 変えられない条件の要約と選ぶ条件の候補に使う列(列の名前と書き方・値の読み方)。
  describeColumns: readonly GridColumn<unknown>[];
  // 選ぶ条件の候補を集める行(データ行。ラベル行は除く)。
  choiceRows: readonly unknown[];
  // ほかに効いている条件(説明の 1 行)。
  otherColumnFilterCount: number;
  globalSearchActive: boolean;
  onApply: (filter: GridAdvancedFilter | null) => void;
};

const OPERATOR_TEXT_KEY: Readonly<Record<AdvancedFilterOperator, keyof PopupLocaleText>> = {
  contains: 'operatorContains',
  notContains: 'operatorNotContains',
  equals: 'operatorEquals',
  notEquals: 'operatorNotEquals',
  startsWith: 'operatorStartsWith',
  endsWith: 'operatorEndsWith',
  greaterThanOrEqual: 'operatorGreaterThanOrEqual',
  greaterThan: 'operatorGreaterThan',
  lessThanOrEqual: 'operatorLessThanOrEqual',
  lessThan: 'operatorLessThan',
  between: 'operatorBetween',
  onOrAfter: 'operatorOnOrAfter',
  onOrBefore: 'operatorOnOrBefore',
  anyOf: 'operatorAnyOf',
  noneOf: 'operatorNoneOf',
  blank: 'operatorBlank',
  notBlank: 'operatorNotBlank',
};

const EMPTY_CHOICES: AdvancedFilterChoices = { options: [], truncated: false };

// 選ぶ条件の候補の控え(列ごと。行か列が変わったら集め直す。条件の行を描くたびに集めないため。React 版と同じ)。
const createChoiceCache = () => {
  let source: { rows: readonly unknown[]; columns: readonly GridColumn<unknown>[] } | null = null;
  const cache = new Map<string, AdvancedFilterChoices>();
  return (rows: readonly unknown[], columns: readonly GridColumn<unknown>[], columnKey: string): AdvancedFilterChoices => {
    if (source === null || source.rows !== rows || source.columns !== columns) {
      cache.clear();
      source = { rows, columns };
    }
    const cached = cache.get(columnKey);
    if (cached !== undefined) {
      return cached;
    }
    const column = columns.find((item) => item.key === columnKey);
    const choices =
      column === undefined
        ? EMPTY_CHOICES
        : collectAdvancedFilterChoices(column, rows.length, (index) => getCellValue(rows[index], column));
    cache.set(columnKey, choices);
    return choices;
  };
};

const operatorLabel = (texts: PopupLocaleText, operator: AdvancedFilterOperator) => String(texts[OPERATOR_TEXT_KEY[operator]]);

// 「{join} の条件に合う行」のような文の {join} の位置に部品を置きます(文言が関数のときは目印を渡して分けます。React 版と同じ)。
const JOIN_MARK = '\u0000';
const splitTemplate = (template: GridLocaleTextTemplate<{ join: string }>): [string, string] => {
  const text = typeof template === 'function' ? template({ join: JOIN_MARK }) : template.replace('{join}', JOIN_MARK);
  const index = text.indexOf(JOIN_MARK);
  return index < 0 ? [text, ''] : [text.slice(0, index), text.slice(index + JOIN_MARK.length)];
};

// select の値を、候補を描いた後に今の値と比べて書きます(戻り値は ref に渡す関数。options は候補が変わったことを知らせる)。
const createSelectValue = (value: () => string, options: () => unknown): ((element: HTMLSelectElement) => void) => {
  const [element, setElement] = createSignal<HTMLSelectElement>();
  createEffect(
    () => [element(), value(), options()] as const,
    ([target, next]) => {
      if (target && target.value !== next) {
        target.value = next;
      }
    },
    { name: 'advancedFilterSelectValue' },
  );
  return (target) => {
    setElement(() => target);
  };
};

function JoinSelect(props: {
  value: ColumnFilterJoin;
  onChange: (join: ColumnFilterJoin) => void;
  label: string;
  texts: PopupLocaleText;
  class: string;
}) {
  const bindValue = createSelectValue(
    () => props.value,
    () => props.texts,
  );
  return (
    <select
      ref={bindValue}
      class={props.class}
      aria-label={props.label}
      onChange={(event) => props.onChange(event.currentTarget.value === 'or' ? 'or' : 'and')}
    >
      <option value="and">{props.texts.advancedFilterJoinAll}</option>
      <option value="or">{props.texts.advancedFilterJoinAny}</option>
    </select>
  );
}

type ConditionPatch = Partial<Pick<AdvancedFilterDraftCondition, 'columnKey' | 'operator' | 'value' | 'valueTo' | 'values'>>;

type ConditionRowProps = {
  condition: AdvancedFilterDraftCondition;
  columns: readonly AdvancedFilterBuilderColumn[];
  resolveFilterType: (columnKey: string) => ColumnFilterUiType | null;
  describeFixed: (item: GridAdvancedFilterItem) => string;
  getChoices: (columnKey: string) => AdvancedFilterChoices;
  onChange: (id: string, patch: ConditionPatch) => void;
  onRemove: (id: string) => void;
  texts: PopupLocaleText;
};

function ValueInput(props: {
  value: string;
  kind: string;
  label: string;
  onInput: (value: string) => void;
}) {
  const bindValue = createInputValue<HTMLInputElement>(() => props.value);
  return (
    <input
      ref={bindValue}
      class="ssg-advanced-filter-input"
      type={props.kind === 'date' ? 'date' : 'text'}
      inputmode={props.kind === 'number' ? 'decimal' : undefined}
      aria-label={props.label}
      onInput={(event) => props.onInput(event.currentTarget.value)}
    />
  );
}

function ConditionRow(props: ConditionRowProps) {
  const removeButton = () => (
    <button
      type="button"
      class="ssg-advanced-filter-remove"
      aria-label={props.texts.advancedFilterRemoveCondition}
      data-ssg-tooltip={props.texts.advancedFilterRemoveCondition}
      onClick={() => props.onRemove(props.condition.id)}
    >
      ×
    </button>
  );
  const fixed = createMemo(() => props.condition.fixed);
  const filterType = createMemo(() => props.resolveFilterType(props.condition.columnKey));
  const kind = createMemo(() => resolveAdvancedFilterValueKind(filterType()) ?? 'text');
  const operators = createMemo(() => ADVANCED_FILTER_OPERATORS[kind()]);
  const arity = createMemo(() => advancedFilterOperatorArity(props.condition.operator));
  const complete = createMemo(() => isAdvancedFilterDraftConditionComplete(props.condition, props.resolveFilterType));
  const columnMissing = createMemo(() => !props.columns.some((column) => column.key === props.condition.columnKey));
  const bindColumn = createSelectValue(
    () => props.condition.columnKey,
    () => [props.columns, columnMissing()],
  );
  const bindOperator = createSelectValue(
    () => props.condition.operator,
    () => [operators(), props.texts],
  );
  const choices = createMemo(() => (arity() === 'choice' ? props.getChoices(props.condition.columnKey) : EMPTY_CHOICES));
  const id = () => props.condition.id;
  return (
    <Show
      when={fixed()}
      fallback={
        <div
          class={`ssg-advanced-filter-row${complete() ? '' : ' ssg-advanced-filter-row--incomplete'}`}
          data-ssg-advanced-filter-row=""
        >
          <select
            ref={bindColumn}
            class="ssg-advanced-filter-column"
            aria-label={props.texts.advancedFilterColumn}
            aria-invalid={complete() ? undefined : 'true'}
            onChange={(event) => props.onChange(id(), { columnKey: event.currentTarget.value })}
          >
            <Show when={columnMissing()}>
              <option value={props.condition.columnKey}>{props.condition.columnKey}</option>
            </Show>
            <For each={props.columns} keyed={(column) => column.key}>
              {(column) => <option value={column().key}>{column().title}</option>}
            </For>
          </select>
          <select
            ref={bindOperator}
            class="ssg-advanced-filter-operator"
            aria-label={props.texts.advancedFilterOperator}
            onChange={(event) => props.onChange(id(), { operator: event.currentTarget.value as AdvancedFilterOperator })}
          >
            <For each={operators()}>
              {(operator) => <option value={operator}>{operatorLabel(props.texts, operator)}</option>}
            </For>
          </select>
          <Show when={arity() === 1}>
            <ValueInput
              value={props.condition.value}
              kind={kind()}
              label={props.texts.advancedFilterValue}
              onInput={(value) => props.onChange(id(), { value })}
            />
          </Show>
          <Show when={arity() === 2}>
            <span class="ssg-advanced-filter-range">
              <ValueInput
                value={props.condition.value}
                kind={kind()}
                label={props.texts.advancedFilterRangeStart}
                onInput={(value) => props.onChange(id(), { value })}
              />
              <span class="ssg-advanced-filter-range-sep" aria-hidden="true">
                {props.texts.advancedFilterRangeSeparator}
              </span>
              <ValueInput
                value={props.condition.valueTo}
                kind={kind()}
                label={props.texts.advancedFilterRangeEnd}
                onInput={(valueTo) => props.onChange(id(), { valueTo })}
              />
            </span>
          </Show>
          <Show when={arity() === 'choice'}>
            <span class="ssg-advanced-filter-choices" role="group" aria-label={props.texts.advancedFilterValue}>
              <Show
                when={choices().options.length > 0}
                fallback={<span class="ssg-advanced-filter-note">{props.texts.advancedFilterChoicesEmpty}</span>}
              >
                <For each={choices().options} keyed={(option) => option.value}>
                  {(option) => {
                    const pressed = () => props.condition.values.includes(option().value);
                    return (
                      <button
                        type="button"
                        class="ssg-advanced-filter-choice"
                        aria-pressed={pressed() ? 'true' : 'false'}
                        onClick={() => {
                          const value = option().value;
                          const values = props.condition.values;
                          props.onChange(id(), {
                            values: values.includes(value) ? values.filter((item) => item !== value) : [...values, value],
                          });
                        }}
                      >
                        {option().label}
                      </button>
                    );
                  }}
                </For>
              </Show>
              <Show when={choices().truncated}>
                <span class="ssg-advanced-filter-note">
                  {formatLocaleText(props.texts.advancedFilterChoicesTruncated, { count: choices().options.length })}
                </span>
              </Show>
            </span>
          </Show>
          {removeButton()}
        </div>
      }
    >
      {(item) => (
        <div class="ssg-advanced-filter-row ssg-advanced-filter-row--fixed" data-ssg-advanced-filter-row="">
          <span class="ssg-advanced-filter-fixed">{props.describeFixed(item())}</span>
          {removeButton()}
        </div>
      )}
    </Show>
  );
}

export function AdvancedFilterBuilder(props: AdvancedFilterBuilderProps) {
  const texts = usePopupLocaleText();
  const headingId = createUniqueId();
  let rootElement: HTMLElement | undefined;
  const store = untrack(() => props.store);
  const readChoices = createChoiceCache();
  const getChoices = (columnKey: string) => readChoices(props.choiceRows, props.describeColumns, columnKey);
  const snapshot = createExternalStoreSignal(store, 'advancedFilterDraft');
  const resolveFilterType = createMemo(() => {
    const columns = props.columns;
    return (columnKey: string) => columns.find((column) => column.key === columnKey)?.filterType ?? null;
  });
  const base = createMemo(() => {
    const applied = props.applied;
    const resolve = resolveFilterType();
    return store.resolveBase(applied, () => draftFromAdvancedFilter(applied, resolve));
  });
  // 下書きは作ったときと同じ詳細フィルターの間だけ読みます(ほかの所で変わったらシェルが捨てる。捨てる前に描くときも読まない)。
  const draft = createMemo((): AdvancedFilterDraft => {
    const current = snapshot();
    return current.draft !== null && current.draftApplied === props.applied ? current.draft : base();
  });
  const built = createMemo(() => buildAdvancedFilterFromDraft(draft(), resolveFilterType(), texts()));
  const dirty = createMemo(() => !isSameAdvancedFilter(built(), props.applied));
  const describeFixed = (item: GridAdvancedFilterItem) =>
    describeAdvancedFilter({ join: 'and', items: [item] }, props.describeColumns, texts());

  // openAdvancedFilter() / チップから開いたときは、最初の欄(条件が無ければ「+ 条件」)へフォーカスを移します(描いた後)。
  createEffect(
    () => snapshot().pendingFocus,
    (pending) => {
      if (!pending) {
        return;
      }
      store.clearFocusRequest();
      const target = rootElement?.querySelector<HTMLElement>(
        '[data-ssg-advanced-filter-row] select, [data-ssg-advanced-filter-row] button, .ssg-advanced-filter-add button',
      );
      target?.focus();
    },
    { name: 'advancedFilterFocus' },
  );

  const update = (next: AdvancedFilterDraft) => store.setDraft(next, props.applied);
  const newCondition = () => {
    const first = props.columns[0];
    return createAdvancedFilterDraftCondition(first?.key ?? '', first?.filterType ?? null);
  };
  const changeCondition = (id: string, patch: ConditionPatch) =>
    update(updateAdvancedFilterDraftCondition(draft(), id, patch, resolveFilterType()));
  const removeItem = (id: string) => update(removeAdvancedFilterDraftItem(draft(), id));

  const otherText = createMemo(() => {
    const items: string[] = [];
    if (props.otherColumnFilterCount > 0) {
      items.push(formatLocaleText(texts().advancedFilterOthersColumns, { count: props.otherColumnFilterCount }));
    }
    if (props.globalSearchActive) {
      items.push(texts().advancedFilterOthersSearch);
    }
    return items.length > 0
      ? formatLocaleText(texts().advancedFilterOthers, { items: items.join(texts().advancedFilterOthersSeparator) })
      : null;
  });
  const rootJoinParts = createMemo(() => splitTemplate(texts().advancedFilterRootJoin));
  const groupJoinParts = createMemo(() => splitTemplate(texts().advancedFilterGroupJoin));
  const joinWord = (join: ColumnFilterJoin) => (join === 'and' ? texts().advancedFilterJoinAnd : texts().advancedFilterJoinOr);
  const joinName = (join: ColumnFilterJoin) => (join === 'and' ? texts().advancedFilterJoinAll : texts().advancedFilterJoinAny);
  const conditionRow = (condition: () => AdvancedFilterDraftCondition) => (
    <ConditionRow
      condition={condition()}
      columns={props.columns}
      resolveFilterType={resolveFilterType()}
      describeFixed={describeFixed}
      getChoices={getChoices}
      onChange={changeCondition}
      onRemove={removeItem}
      texts={texts()}
    />
  );
  const joinMark = (index: () => number, join: () => ColumnFilterJoin) => (
    <span class="ssg-advanced-filter-join" aria-hidden={index() === 0 ? 'true' : undefined}>
      {index() === 0 ? '' : joinWord(join())}
    </span>
  );
  const groupView = (group: () => AdvancedFilterDraftGroup) => {
    const label = () => formatLocaleText(texts().advancedFilterGroupJoin, { join: joinName(group().join) });
    return (
      <div class="ssg-advanced-filter-group" role="group" aria-label={label()}>
        <div class="ssg-advanced-filter-group-head">
          <span class="ssg-advanced-filter-group-label">
            {groupJoinParts()[0]}
            <JoinSelect
              class="ssg-advanced-filter-join-select"
              value={group().join}
              label={label()}
              texts={texts()}
              onChange={(join) => update(setAdvancedFilterDraftJoin(draft(), join, group().id))}
            />
            {groupJoinParts()[1]}
          </span>
          <button
            type="button"
            class="ssg-advanced-filter-remove"
            aria-label={texts().advancedFilterRemoveGroup}
            data-ssg-tooltip={texts().advancedFilterRemoveGroup}
            onClick={() => removeItem(group().id)}
          >
            ×
          </button>
        </div>
        <For each={group().items} keyed={(child) => child.id}>
          {(child, childIndex) => (
            <div class="ssg-advanced-filter-item">
              {joinMark(childIndex, () => group().join)}
              {conditionRow(child)}
            </div>
          )}
        </For>
        <div class="ssg-advanced-filter-add ssg-advanced-filter-add--group">
          <button
            type="button"
            class="ssg-advanced-filter-add-button"
            onClick={() => update(addAdvancedFilterDraftCondition(draft(), newCondition(), group().id))}
          >
            {texts().advancedFilterAddCondition}
          </button>
        </div>
      </div>
    );
  };
  // 条件かまとまりか(同じ id のまま種類は変わらない)。
  const asCondition = (item: () => AdvancedFilterDraftItem) => () => item() as AdvancedFilterDraftCondition;
  const asGroup = (item: () => AdvancedFilterDraftItem) => () => item() as AdvancedFilterDraftGroup;

  return (
    <section
      class="ssg-advanced-filter"
      aria-labelledby={headingId}
      ref={(node) => {
        rootElement = node;
      }}
    >
      <h3 id={headingId} class="ssg-advanced-filter-title">
        {texts().advancedFilterTitle}
      </h3>
      <Show when={otherText()}>{(text) => <p class="ssg-advanced-filter-info">{text()}</p>}</Show>
      <Show when={props.columns.length > 0} fallback={<p class="ssg-advanced-filter-empty">{texts().advancedFilterNoColumns}</p>}>
        <div class="ssg-advanced-filter-top">
          {rootJoinParts()[0]}
          <JoinSelect
            class="ssg-advanced-filter-join-select"
            value={draft().join}
            label={formatLocaleText(texts().advancedFilterRootJoin, { join: joinName(draft().join) })}
            texts={texts()}
            onChange={(join) => update(setAdvancedFilterDraftJoin(draft(), join))}
          />
          {rootJoinParts()[1]}
        </div>
        <Show when={draft().items.length === 0}>
          <p class="ssg-advanced-filter-empty">{texts().advancedFilterEmpty}</p>
        </Show>
        <div class="ssg-advanced-filter-items">
          <For each={draft().items} keyed={(item) => item.id}>
            {(item, index) => (
              <div class="ssg-advanced-filter-item">
                {joinMark(index, () => draft().join)}
                {untrack(item).type === 'condition' ? conditionRow(asCondition(item)) : groupView(asGroup(item))}
              </div>
            )}
          </For>
        </div>
        <div class="ssg-advanced-filter-add">
          <button
            type="button"
            class="ssg-advanced-filter-add-button"
            onClick={() => update(addAdvancedFilterDraftCondition(draft(), newCondition()))}
          >
            {texts().advancedFilterAddCondition}
          </button>
          <button
            type="button"
            class="ssg-advanced-filter-add-button"
            onClick={() => update(addAdvancedFilterDraftGroup(draft(), newCondition()))}
          >
            {texts().advancedFilterAddGroup}
          </button>
        </div>
        <p class="ssg-advanced-filter-hint">{texts().advancedFilterHint}</p>
      </Show>
      <div class="ssg-advanced-filter-foot">
        <span class="ssg-advanced-filter-state" role="status" data-ssg-dirty={dirty() ? '' : undefined}>
          {dirty() ? texts().advancedFilterDirty : texts().advancedFilterClean}
        </span>
        <button
          type="button"
          class="ssg-filter-btn-secondary ssg-advanced-filter-revert"
          disabled={!dirty()}
          onClick={() => store.setDraft(null)}
        >
          {texts().advancedFilterRevert}
        </button>
        <button
          type="button"
          class="ssg-advanced-filter-clear"
          disabled={draft().items.length === 0}
          onClick={() => update(EMPTY_ADVANCED_FILTER_DRAFT)}
        >
          {texts().advancedFilterClearAll}
        </button>
        <button
          type="button"
          class="ssg-filter-btn-primary ssg-advanced-filter-apply"
          disabled={!dirty()}
          onClick={() => {
            const next = built();
            store.setDraft(null);
            props.onApply(next);
          }}
        >
          {texts().apply}
        </button>
      </div>
    </section>
  );
}