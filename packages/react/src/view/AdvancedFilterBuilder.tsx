// 追加(1.21.0 / 詳細フィルター): ツールパネルの「フィルター」のタブの詳細フィルターの組み立ての画面です(後から読むかたまり。
//   機能 advancedFilter の AdvancedFilterSection が読んで描く)。
//   - 見本の選択 2: 2 段(一番外の条件とまとまり + まとまりの中の条件)。3 段目以上(applyState で入れたもの)は要約と × だけ。
//   - 見本の選択 4: 「適用」を押すまで表は変えない。下書きはシェルの置き場(core engine/advancedFilterDraftStore)に残る。
//   - 見本の選択 5: 「を含まない」「等しくない」「のどれでもない」は詳細フィルターだけ(列フィルターの画面には足さない)。
//   下書きの形と操作は core logic/advancedFilterDraft(Solid 版と同じ)。
import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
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
import { usePopupLocaleText } from '../hooks/usePopupLocaleText';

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

// 選ぶ条件の候補の控え(列ごと。行か列が変わったら集め直す。条件の行を描くたびに集めないため)。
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

// 「{join} の条件に合う行」のような文の {join} の位置に部品を置きます(文言が関数のときは目印を渡して分けます)。
const JOIN_MARK = '\u0000';
const splitTemplate = (template: GridLocaleTextTemplate<{ join: string }>): [string, string] => {
  const text = typeof template === 'function' ? template({ join: JOIN_MARK }) : template.replace('{join}', JOIN_MARK);
  const index = text.indexOf(JOIN_MARK);
  return index < 0 ? [text, ''] : [text.slice(0, index), text.slice(index + JOIN_MARK.length)];
};

function JoinSelect({
  value,
  onChange,
  label,
  texts,
  className,
}: {
  value: ColumnFilterJoin;
  onChange: (join: ColumnFilterJoin) => void;
  label: string;
  texts: PopupLocaleText;
  className: string;
}) {
  return (
    <select
      className={className}
      value={value}
      aria-label={label}
      onChange={(event) => onChange(event.target.value === 'or' ? 'or' : 'and')}
    >
      <option value="and">{texts.advancedFilterJoinAll}</option>
      <option value="or">{texts.advancedFilterJoinAny}</option>
    </select>
  );
}

type ConditionRowProps = {
  condition: AdvancedFilterDraftCondition;
  columns: readonly AdvancedFilterBuilderColumn[];
  resolveFilterType: (columnKey: string) => ColumnFilterUiType | null;
  describeFixed: (item: GridAdvancedFilterItem) => string;
  getChoices: (columnKey: string) => AdvancedFilterChoices;
  onChange: (
    id: string,
    patch: Partial<Pick<AdvancedFilterDraftCondition, 'columnKey' | 'operator' | 'value' | 'valueTo' | 'values'>>,
  ) => void;
  onRemove: (id: string) => void;
  texts: PopupLocaleText;
};

function ConditionRow({
  condition,
  columns,
  resolveFilterType,
  describeFixed,
  getChoices,
  onChange,
  onRemove,
  texts,
}: ConditionRowProps) {
  const removeButton = (
    <button
      type="button"
      className="ssg-advanced-filter-remove"
      aria-label={texts.advancedFilterRemoveCondition}
      data-ssg-tooltip={texts.advancedFilterRemoveCondition}
      onClick={() => onRemove(condition.id)}
    >
      ×
    </button>
  );
  if (condition.fixed !== undefined) {
    return (
      <div className="ssg-advanced-filter-row ssg-advanced-filter-row--fixed" data-ssg-advanced-filter-row="">
        <span className="ssg-advanced-filter-fixed">{describeFixed(condition.fixed)}</span>
        {removeButton}
      </div>
    );
  }
  const filterType = resolveFilterType(condition.columnKey);
  const kind = resolveAdvancedFilterValueKind(filterType) ?? 'text';
  const operators = ADVANCED_FILTER_OPERATORS[kind];
  const arity = advancedFilterOperatorArity(condition.operator);
  const complete = isAdvancedFilterDraftConditionComplete(condition, resolveFilterType);
  const columnMissing = !columns.some((column) => column.key === condition.columnKey);
  let valueArea: ReactNode = null;
  if (arity === 1 || arity === 2) {
    const inputType = kind === 'date' ? 'date' : 'text';
    const inputMode = kind === 'number' ? 'decimal' : undefined;
    const first = (
      <input
        className="ssg-advanced-filter-input"
        type={inputType}
        inputMode={inputMode}
        value={condition.value}
        aria-label={arity === 2 ? texts.advancedFilterRangeStart : texts.advancedFilterValue}
        onChange={(event) => onChange(condition.id, { value: event.target.value })}
      />
    );
    valueArea =
      arity === 1 ? (
        first
      ) : (
        <span className="ssg-advanced-filter-range">
          {first}
          <span className="ssg-advanced-filter-range-sep" aria-hidden="true">
            {texts.advancedFilterRangeSeparator}
          </span>
          <input
            className="ssg-advanced-filter-input"
            type={inputType}
            inputMode={inputMode}
            value={condition.valueTo}
            aria-label={texts.advancedFilterRangeEnd}
            onChange={(event) => onChange(condition.id, { valueTo: event.target.value })}
          />
        </span>
      );
  } else if (arity === 'choice') {
    const choices = getChoices(condition.columnKey);
    const selected = new Set(condition.values);
    valueArea = (
      <span className="ssg-advanced-filter-choices" role="group" aria-label={texts.advancedFilterValue}>
        {choices.options.length === 0 ? (
          <span className="ssg-advanced-filter-note">{texts.advancedFilterChoicesEmpty}</span>
        ) : (
          choices.options.map((option) => {
            const pressed = selected.has(option.value);
            return (
              <button
                key={option.value}
                type="button"
                className="ssg-advanced-filter-choice"
                aria-pressed={pressed}
                onClick={() =>
                  onChange(condition.id, {
                    values: pressed
                      ? condition.values.filter((value) => value !== option.value)
                      : [...condition.values, option.value],
                  })
                }
              >
                {option.label}
              </button>
            );
          })
        )}
        {choices.truncated ? (
          <span className="ssg-advanced-filter-note">
            {formatLocaleText(texts.advancedFilterChoicesTruncated, { count: choices.options.length })}
          </span>
        ) : null}
      </span>
    );
  }
  return (
    <div
      className={`ssg-advanced-filter-row${complete ? '' : ' ssg-advanced-filter-row--incomplete'}`}
      data-ssg-advanced-filter-row=""
    >
      <select
        className="ssg-advanced-filter-column"
        value={condition.columnKey}
        aria-label={texts.advancedFilterColumn}
        aria-invalid={complete ? undefined : true}
        onChange={(event) => onChange(condition.id, { columnKey: event.target.value })}
      >
        {columnMissing ? <option value={condition.columnKey}>{condition.columnKey}</option> : null}
        {columns.map((column) => (
          <option key={column.key} value={column.key}>
            {column.title}
          </option>
        ))}
      </select>
      <select
        className="ssg-advanced-filter-operator"
        value={condition.operator}
        aria-label={texts.advancedFilterOperator}
        onChange={(event) => onChange(condition.id, { operator: event.target.value as AdvancedFilterOperator })}
      >
        {operators.map((operator) => (
          <option key={operator} value={operator}>
            {operatorLabel(texts, operator)}
          </option>
        ))}
      </select>
      {valueArea}
      {removeButton}
    </div>
  );
}

export function AdvancedFilterBuilder({
  applied,
  store,
  columns,
  describeColumns,
  choiceRows,
  otherColumnFilterCount,
  globalSearchActive,
  onApply,
}: AdvancedFilterBuilderProps) {
  const texts = usePopupLocaleText();
  const headingId = useId();
  const rootRef = useRef<HTMLElement | null>(null);
  const [readChoices] = useState(createChoiceCache);
  const getChoices = (columnKey: string) => readChoices(choiceRows, describeColumns, columnKey);
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const resolveFilterType = useCallback(
    (columnKey: string) => columns.find((column) => column.key === columnKey)?.filterType ?? null,
    [columns],
  );
  const base = store.resolveBase(applied, () => draftFromAdvancedFilter(applied, resolveFilterType));
  // 下書きは作ったときと同じ詳細フィルターの間だけ読みます(ほかの所で変わったらシェルが捨てる。捨てる前に描くときも読まない)。
  const draft = snapshot.draft !== null && snapshot.draftApplied === applied ? snapshot.draft : base;
  const built = useMemo(() => buildAdvancedFilterFromDraft(draft, resolveFilterType, texts), [draft, resolveFilterType, texts]);
  const dirty = !isSameAdvancedFilter(built, applied);
  const describeFixed = useCallback(
    (item: GridAdvancedFilterItem) => describeAdvancedFilter({ join: 'and', items: [item] }, describeColumns, texts),
    [describeColumns, texts],
  );

  // openAdvancedFilter() / チップから開いたときは、最初の欄(条件が無ければ「+ 条件」)へフォーカスを移します。
  const pendingFocus = snapshot.pendingFocus;
  useEffect(() => {
    if (!pendingFocus) {
      return;
    }
    store.clearFocusRequest();
    const target = rootRef.current?.querySelector<HTMLElement>(
      '[data-ssg-advanced-filter-row] select, [data-ssg-advanced-filter-row] button, .ssg-advanced-filter-add button',
    );
    target?.focus();
  }, [pendingFocus, store]);

  const update = (next: AdvancedFilterDraft) => store.setDraft(next, applied);
  const newCondition = () => createAdvancedFilterDraftCondition(columns[0]?.key ?? '', columns[0]?.filterType ?? null);
  const changeCondition: ConditionRowProps['onChange'] = (id, patch) =>
    update(updateAdvancedFilterDraftCondition(draft, id, patch, resolveFilterType));
  const removeItem = (id: string) => update(removeAdvancedFilterDraftItem(draft, id));

  const otherItems: string[] = [];
  if (otherColumnFilterCount > 0) {
    otherItems.push(formatLocaleText(texts.advancedFilterOthersColumns, { count: otherColumnFilterCount }));
  }
  if (globalSearchActive) {
    otherItems.push(texts.advancedFilterOthersSearch);
  }
  const [rootBefore, rootAfter] = splitTemplate(texts.advancedFilterRootJoin);
  const [groupBefore, groupAfter] = splitTemplate(texts.advancedFilterGroupJoin);
  const joinWord = (join: ColumnFilterJoin) => (join === 'and' ? texts.advancedFilterJoinAnd : texts.advancedFilterJoinOr);
  const joinName = (join: ColumnFilterJoin) => (join === 'and' ? texts.advancedFilterJoinAll : texts.advancedFilterJoinAny);
  const rowProps = { columns, resolveFilterType, describeFixed, getChoices, onChange: changeCondition, onRemove: removeItem, texts };

  return (
    <section className="ssg-advanced-filter" aria-labelledby={headingId} ref={rootRef}>
      <h3 id={headingId} className="ssg-advanced-filter-title">
        {texts.advancedFilterTitle}
      </h3>
      {otherItems.length > 0 ? (
        <p className="ssg-advanced-filter-info">
          {formatLocaleText(texts.advancedFilterOthers, { items: otherItems.join(texts.advancedFilterOthersSeparator) })}
        </p>
      ) : null}
      {columns.length === 0 ? (
        <p className="ssg-advanced-filter-empty">{texts.advancedFilterNoColumns}</p>
      ) : (
        <>
          <div className="ssg-advanced-filter-top">
            {rootBefore}
            <JoinSelect
              className="ssg-advanced-filter-join-select"
              value={draft.join}
              label={formatLocaleText(texts.advancedFilterRootJoin, { join: joinName(draft.join) })}
              texts={texts}
              onChange={(join) => update(setAdvancedFilterDraftJoin(draft, join))}
            />
            {rootAfter}
          </div>
          {draft.items.length === 0 ? <p className="ssg-advanced-filter-empty">{texts.advancedFilterEmpty}</p> : null}
          <div className="ssg-advanced-filter-items">
            {draft.items.map((item, index) => (
              <div key={item.id} className="ssg-advanced-filter-item">
                <span className="ssg-advanced-filter-join" aria-hidden={index === 0 ? true : undefined}>
                  {index === 0 ? '' : joinWord(draft.join)}
                </span>
                {item.type === 'condition' ? (
                  <ConditionRow condition={item} {...rowProps} />
                ) : (
                  <div
                    className="ssg-advanced-filter-group"
                    role="group"
                    aria-label={formatLocaleText(texts.advancedFilterGroupJoin, { join: joinName(item.join) })}
                  >
                    <div className="ssg-advanced-filter-group-head">
                      <span className="ssg-advanced-filter-group-label">
                        {groupBefore}
                        <JoinSelect
                          className="ssg-advanced-filter-join-select"
                          value={item.join}
                          label={formatLocaleText(texts.advancedFilterGroupJoin, { join: joinName(item.join) })}
                          texts={texts}
                          onChange={(join) => update(setAdvancedFilterDraftJoin(draft, join, item.id))}
                        />
                        {groupAfter}
                      </span>
                      <button
                        type="button"
                        className="ssg-advanced-filter-remove"
                        aria-label={texts.advancedFilterRemoveGroup}
                        data-ssg-tooltip={texts.advancedFilterRemoveGroup}
                        onClick={() => removeItem(item.id)}
                      >
                        ×
                      </button>
                    </div>
                    {item.items.map((child, childIndex) => (
                      <div key={child.id} className="ssg-advanced-filter-item">
                        <span className="ssg-advanced-filter-join" aria-hidden={childIndex === 0 ? true : undefined}>
                          {childIndex === 0 ? '' : joinWord(item.join)}
                        </span>
                        <ConditionRow condition={child} {...rowProps} />
                      </div>
                    ))}
                    <div className="ssg-advanced-filter-add ssg-advanced-filter-add--group">
                      <button
                        type="button"
                        className="ssg-advanced-filter-add-button"
                        onClick={() => update(addAdvancedFilterDraftCondition(draft, newCondition(), item.id))}
                      >
                        {texts.advancedFilterAddCondition}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="ssg-advanced-filter-add">
            <button
              type="button"
              className="ssg-advanced-filter-add-button"
              onClick={() => update(addAdvancedFilterDraftCondition(draft, newCondition()))}
            >
              {texts.advancedFilterAddCondition}
            </button>
            <button
              type="button"
              className="ssg-advanced-filter-add-button"
              onClick={() => update(addAdvancedFilterDraftGroup(draft, newCondition()))}
            >
              {texts.advancedFilterAddGroup}
            </button>
          </div>
          <p className="ssg-advanced-filter-hint">{texts.advancedFilterHint}</p>
        </>
      )}
      <div className="ssg-advanced-filter-foot">
        <span className="ssg-advanced-filter-state" role="status" data-ssg-dirty={dirty ? '' : undefined}>
          {dirty ? texts.advancedFilterDirty : texts.advancedFilterClean}
        </span>
        <button type="button" className="ssg-filter-btn-secondary ssg-advanced-filter-revert" disabled={!dirty} onClick={() => store.setDraft(null)}>
          {texts.advancedFilterRevert}
        </button>
        <button
          type="button"
          className="ssg-advanced-filter-clear"
          disabled={draft.items.length === 0}
          onClick={() => update(EMPTY_ADVANCED_FILTER_DRAFT)}
        >
          {texts.advancedFilterClearAll}
        </button>
        <button
          type="button"
          className="ssg-filter-btn-primary ssg-advanced-filter-apply"
          disabled={!dirty}
          onClick={() => {
            store.setDraft(null);
            onApply(built);
          }}
        >
          {texts.apply}
        </button>
      </div>
    </section>
  );
}