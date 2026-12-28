// 追加(差し込み式 段階 5): フィルター(グローバルフィルター / 列フィルター)の機能です。
//   - エンジン側: 行パイプラインの列フィルターの段(core engine/columnFilterStage)と、相対日付プリセットの日付の
//     変わり目の見張り(core controllers/dateRolloverStore)。
//   - シェル側(どれもシェルにあったときと同じ位置・同じ順番で hook を呼びます):
//     - useFilterOrder: グローバルフィルターの適用(大きなデータは時間分割。hooks/useGlobalFilteredOrder)と、
//       相対日付プリセットの基準日の購読 + 範囲のキー(監査 L-15)。
//     - useFilterPopover: 列フィルターのポップオーバーの controller の接続('auto' 列の種別の推定とキャッシュ込み)。
//     - useFilterPopoverViews: ポップオーバーの部品(別チャンク)の読み込み。
//     - useFilterPopoverContent: 候補の収集(同期 / 時間分割 / getFilterOptions)・派生値・コマンド群(core
//       engine/filterPopoverCommands。差し込み式 段階 5 からはエンジンではなくこの hook が作る)と、ポップオーバーの描画。
//     - useFilterManagement: 適用中フィルターの一覧 / 「フィルターを追加」の候補列(ツールパネルのフィルタータブと
//       フィルターチップバーで共用)と、対象列へ横スクロールしてポップオーバーを開くジャンプ。
//     - FilterChipBar: フィルターチップバー(showFilterChipBar)。
//   変更(/lazy の初回を軽くする 2026-12-28): order / popover / management の hook の本体は features/filteringHost へ移し、ここからは
//   中身(FilteringParts)を渡します(/lazy は届くまで中身なしで同じ hook を呼ぶ)。
//   機能セットに無い構成では enableColumnFilter / enableGlobalFilter を false として扱い(createSpreadsheetGrid)、
//   行は絞り込みません(代役の useFilterOrder は baseOrder をそのまま返し、ポップオーバーは開かない)。
import { ownValue } from '@ishibashi0112/spreadsheet-grid-core/internal/utils/ownValue';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { createColumnFilterStage } from '@ishibashi0112/spreadsheet-grid-core/internal/engine/columnFilterStage';
import {
  createFilterPopoverCommands,
  createFilterPopoverDerivedResolver,
} from '@ishibashi0112/spreadsheet-grid-core/internal/engine/filterPopoverCommands';
import { createDateRolloverStore } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/dateRolloverStore';
import { usesFilterOptions } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/selectOptionsCollector';
import {
  columnFiltersUseRelativeDate,
  columnFilterValueToDraftText,
  isActiveColumnFilterValue,
  isNumberColumnFilterValue,
  isSetColumnFilterValue,
  resolveRelativeDateFilterKey,
  toDateSetKey,
  toGlobalFilterColumns,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/filtering';
import {
  createColumnFilterDescribeOptions,
  describeColumnFilterValue,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/filterSummary';
import { normalizeDateFilterPresets } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/dateFilterPresets';
import { formatLocaleText } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeText';
// 追加(英語対応): フィルターの機能だけが使う文言(既定は localeTextFiltering.ts。機能の localeText でシェルが埋める)。
import { DEFAULT_FILTERING_LOCALE_TEXT } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextFeatures';
import type { FeatureLocaleText } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeText';

type FilteringTexts = FeatureLocaleText<typeof DEFAULT_FILTERING_LOCALE_TEXT>;
import { createAutoColumnFilterTypeResolver } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/autoFilterType';
import {
  resolveColumnFilterConditions,
  usesTextFilterOperators,
  warnIgnoredFilterConditions,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/columnFilterConditions';
import {
  buildFilterOptions,
  hasCustomFilterView,
  readCustomFilterValue,
  warnIgnoredCustomFilterItems,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/customFilter';
import { getCellValue } from '@ishibashi0112/spreadsheet-grid-core/internal/utils/permissions';
import { useController } from '../hooks/useController';
import {
  createGlobalFilteredOrderRunner,
  resolveSyncGlobalFilteredOrder,
  selectGlobalFilteredOrderResult,
} from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/globalFilteredOrder';
import {
  createFilterPopoverController,
  resolveOpenedFilterColumn,
} from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/filterPopoverController';
import {
  useFilterManagementHost,
  useFilterOrderHost,
  useFilterPopoverHost,
  useFilterPopoverViewsHost,
  type FilteringParts,
} from './filteringHost';
import { buildFilterManagerAddableColumns, buildFilterManagerEntries, jumpToColumnFilter } from './filterManagement';
import { useAsyncSelectOptionsSource } from '../hooks/useAsyncSelectOptionsSource';
import useColumnSelectOptionsCollector from '../hooks/useColumnSelectOptionsCollector';
import GridFilterChipBar from '../view/GridFilterChipBar';
import type {
  FilterManagementFeatureArgs,
  FilterOrderFeatureArgs,
  FilterPopoverContentFeatureArgs,
  FilterPopoverFeatureArgs,
  GridFeature,
  GridFeatureParts,
} from './types';

// 追加(1.0.2 / B-08): 候補を固定していないときの空の rows(参照を安定させる)。
const NO_OPTION_ROWS: readonly never[] = [];

const useFilterPopoverContent = <T extends object,>({
  filterPopover,
  views,
  rows,
  columnFilters,
  filterableColumns,
  globalFilterText,
  getFilterOptions,
  isServerSide,
  dispatch,
  renderFilterDateInput,
  popoverSlot,
  portalClassName,
  localeTexts,
  columnTitles,
}: FilterPopoverContentFeatureArgs<T>): ReactNode => {
  const texts = localeTexts as FilteringTexts;
  const {
    filterPopoverState,
    filterPopoverLayout,
    filterPopoverRef,
    filterTextInputRef,
    filterSelectRef,
    openedFilterColumn,
    openedFilterType,
    closeColumnFilterPopover,
    updateFilterPopoverDraft,
    updateFilterPopoverNumberDraft,
    updateFilterPopoverTextDraft,
    updateFilterPopoverDateDraft,
    updateFilterPopoverSecondDraft,
    patchFilterPopoverDrafts,
    updateFilterPopoverCustomDraft,
    readFilterPopoverSnapshot,
  } = filterPopover;

  // 追加(DS-4 #1): rows[index] の対象列セル値アクセサです。identity は rows/openedFilterColumn に
  //   連動し、これが変わったときだけ候補収集をやり直します(旧 getColumnSelectOptions の [rows]
  //   依存と等価)。set 即時適用の再レンダー(uiState 変化)では rows/openedFilterColumn とも不変の
  //   ため identity が保たれ、収集の再実行は起きません(open 中の再収集なしを維持)。
  // 修正(audit L-06): dateSet 列は照合と同じ正規化日付キー(toDateSetKey)で候補を集めます。Date 値のセルが
  //   String(Date)('Thu Jul 02 2026 …')の候補になり、年月日ツリーに出ず選んでも一致しなかったため。
  //   文字列セルは後段の normalizeDateSetOptions と同じキーになるだけで結果は変わりません。
  // 追加(1.0.2 / 2026-11-09 実アプリの総点検 B-08): 開いている間は、候補を開いたときの rows から集めたまま固定します。
  //   rows がよく変わる表(株価ボードのように毎秒など)では、開いている間も候補の一覧が作り直されて並びが動き、押した値と
  //   違う値のチェックを外すことがありました。開いたときに rows が空だった(読み込み中)ときは、行が来た時点の rows で
  //   固定します。閉じたら離します(古い rows を持ち続けない)。
  const openedOptionsKey = openedFilterColumn ? String(openedFilterColumn.key) : null;
  const [optionRowsHold, setOptionRowsHold] = useState<{ key: string | null; rows: readonly T[] }>(() => ({
    key: null,
    rows: NO_OPTION_ROWS,
  }));
  let optionRows: readonly T[] = rows;
  if (openedOptionsKey === null) {
    if (optionRowsHold.key !== null) {
      setOptionRowsHold({ key: null, rows: NO_OPTION_ROWS });
    }
  } else if (optionRowsHold.key !== openedOptionsKey || (optionRowsHold.rows.length === 0 && rows.length > 0)) {
    setOptionRowsHold({ key: openedOptionsKey, rows });
  } else {
    optionRows = optionRowsHold.rows;
  }
  const openedFilterIsDateSet = openedFilterType === 'dateSet';
  const getOpenedColumnRawValueAt = useCallback(
    (index: number): unknown => {
      if (!openedFilterColumn) {
        return undefined;
      }
      const value = getCellValue(optionRows[index], openedFilterColumn);
      return openedFilterIsDateSet ? toDateSetKey(value) : value;
    },
    [optionRows, openedFilterColumn, openedFilterIsDateSet],
  );

  // 変更(DS-4 #1): 候補収集を「通常規模=同期 / 大規模(>閾値)=時間分割の非同期」へ。
  //   旧実装は open レンダーで同期 useMemo を 1 回走らせる eager 方式で、500k/1M では
  //   その 1 回(reduce + ソート ≈ 0.4〜1s)が主スレッドを塞いでいました(deferred 化は
  //   thrash のため不可)。通常規模はフック内の同期 useMemo で従来どおり即時確定し(チラつき無・
  //   バイト等価)、大規模のみ yieldToMain で時間分割し、収集中は popover を収集中表示にします。
  //   options 配列は同期/非同期いずれも logic/selectOptions の共有コレクタ経由でバイト等価です。
  // 追加(async-options): 開いている列が getFilterOptions の対象か(静的 filterOptions 指定列は従来どおり静的、
  //   候補を使わない種別は対象外)。対象なら rows 収集フックには column=null を渡して収集を止め、非同期ソースの
  //   結果を使います。優先順位: column.filterOptions > getFilterOptions > rows 自動収集。
  const openedColumnUsesAsyncOptions =
    getFilterOptions != null &&
    openedFilterColumn != null &&
    usesFilterOptions(openedFilterColumn, openedFilterType) &&
    !(openedFilterColumn.filterOptions && openedFilterColumn.filterOptions.length > 0);
  const asyncSelectOptions = useAsyncSelectOptionsSource<T>({
    columnKey: openedColumnUsesAsyncOptions ? openedFilterColumn.key : null,
    column: openedColumnUsesAsyncOptions ? openedFilterColumn : null,
    columnFilters: columnFilters,
    globalText: globalFilterText,
    fetch: getFilterOptions ?? null,
  });
  const collectedSelectOptions = useColumnSelectOptionsCollector({
    column: openedColumnUsesAsyncOptions ? null : openedFilterColumn,
    rowCount: optionRows.length,
    getRawValueAt: getOpenedColumnRawValueAt,
    numeric: openedFilterType === 'numberSet',
  });
  const {
    options: openedFilterSelectOptions,
    allValues: openedFilterAllValues,
    status: openedFilterOptionsStatus,
    progress: openedFilterOptionsProgress,
    truncated: openedFilterOptionsTruncated,
    errorMessage: openedFilterOptionsErrorMessage,
  } = openedColumnUsesAsyncOptions ? asyncSelectOptions.result : collectedSelectOptions;

  // 変更(本体分解 E-4b): popover の派生値(dateSet 正規化候補 / 全値集合 / set 選択状態 / 反転可否 / 複合列か)と
  //   コマンド群(set のチェック・すべて選択・検索確定・クリア、複合列の条件編集と個別クリア、適用 / クリア)は
  //   engine/filterPopoverCommands.ts(React 非依存)へ移設しました。
  //   差し込み式 段階 5 からは機能の hook がリゾルバ / コマンド群を作ります(エンジンには持たない)。
  const [resolveFilterPopoverDerived] = useState(createFilterPopoverDerivedResolver<T>);
  const filterPopoverDerived = useMemo(
    () =>
      resolveFilterPopoverDerived({
        openedFilterColumn,
        openedFilterType,
        openedFilterSelectOptions,
        openedFilterAllValues,
        columnFilters: columnFilters,
      }),
    [
      resolveFilterPopoverDerived,
      openedFilterColumn,
      openedFilterType,
      openedFilterSelectOptions,
      openedFilterAllValues,
      columnFilters,
    ],
  );
  const {
    openedPopoverSelectOptions,
    openedSetFilterValue,
    openedSetSelection,
  } = filterPopoverDerived;
  const filterPopoverCommands = useController(
    () => createFilterPopoverCommands<T>(),
    {
      filterPopoverState,
      openedFilterColumn,
      openedFilterType,
      columnFilters: columnFilters,
      derived: filterPopoverDerived,
      dispatch,
      closeColumnFilterPopover,
      updateNumberDraft: updateFilterPopoverNumberDraft,
      updateTextDraft: updateFilterPopoverTextDraft,
      updateDateDraft: updateFilterPopoverDateDraft,
      filterTexts: localeTexts,
      updateSecondDraft: updateFilterPopoverSecondDraft,
      patchDrafts: patchFilterPopoverDrafts,
      readPopoverState: () => readFilterPopoverSnapshot().state,
      updateCustomDraft: updateFilterPopoverCustomDraft,
      filterableColumns,
    },
  );
  const {
    handleSetFilterValueToggle,
    handleSetFilterSelectAllChange,
    handleSetFilterReplaceSelection,
    clearSetFilterPopoverValue,
    handleNumberConditionDraftChange,
    handleTextConditionDraftChange,
    handleDateConditionDraftChange,
    handleComboConditionClear,
    handleComboSelectionClear,
    handleSecondConditionAdd,
    handleSecondConditionChange,
    handleSecondConditionRemove,
    applyFilterPopoverValue,
    clearFilterPopoverValue,
    getCustomFilterActions,
  } = filterPopoverCommands;

  // ── filter popover ────────────────────────────────────
  // 変更(12-A): set フィルター値はオブジェクトのため String() 直書きを避け、
  //             現在値テキストをここで type 別に整形します(set は popover 側で
  //             件数カウンタを表示するため参考表示のみです)。
  const openedFilterCurrentValueText = (() => {
    if (!openedFilterColumn) {
      return texts.filterCurrentNone;
    }
    const rawValue = ownValue(columnFilters, openedFilterColumn.key);
    if (isSetColumnFilterValue(rawValue)) {
      // 変更(反転set): exclude は「除外中」表示にします(total 非依存で正確)。
      return formatLocaleText(
        rawValue.mode === 'exclude' ? texts.filterCurrentExcluded : texts.filterCurrentSelected,
        { count: rawValue.values.length },
      );
    }
    // 追加(記述子化 / number): number 記述子は raw(式そのもの)を現在値表示にします。
    // 変更(英語対応): 既定の書き方の raw は文言の表で作り直します(raw は言語によらず日本語のため。describeColumnFilterValue)。
    if (isNumberColumnFilterValue(rawValue)) {
      return describeColumnFilterValue(rawValue, { texts: localeTexts });
    }
    // 追加(1.17.0 / 2 つの条件): 条件の種類(mode)か 2 つ目の条件のある text / date は文で出します(「"ペン" を含む または …」)。
    if (usesTextFilterOperators(rawValue)) {
      return describeColumnFilterValue(rawValue!, { texts: localeTexts });
    }
    // 変更(記述子化): text/date/select は記述子のため String() 直書きでは "[object Object]" に
    //   なります。表示文字列は columnFilterValueToDraftText 経由で取り出します(custom は空 → なし)。
    const text = columnFilterValueToDraftText(rawValue);
    return text.trim() ? text : texts.filterCurrentNone;
  })();

  // 追加(preset-opt): 開いている列のプリセット構成(正規形)です。popover のチップ描画・
  //   候補連動・サマリーのラベル逆引きが共有します(dateSet 以外の列では実質未使用)。
  const openedDatePresets = openedFilterColumn
    ? normalizeDateFilterPresets(openedFilterColumn.dateFilterPresets, localeTexts)
    : undefined;

  // 追加(filter-ext B/C): 複合(numberSet / textSet)popover のフッター上サマリーです
  //   (「10 以上 かつ 3 件を選択」)。即時適用モデルのため、適用済み記述子からそのまま
  //   生成すれば表示と結果が常に一致します。
  // 変更(dogfood DU-07): select / set の値はラベルで、数値の条件は列の valueFormatter で出します。
  const openedComboSummaryText =
    openedFilterColumn && openedSetFilterValue && isActiveColumnFilterValue(openedSetFilterValue)
      ? describeColumnFilterValue(openedSetFilterValue, createColumnFilterDescribeOptions(openedFilterColumn, localeTexts))
      : localeTexts.filterNone;

  // 追加(2.5.0 / 列の自前のフィルター画面): 描く関数と、渡すもの(footer と texts は画面の部品が足す)。
  const customFilterValue =
    openedFilterColumn !== null ? readCustomFilterValue(ownValue(columnFilters, openedFilterColumn.key)) : undefined;
  const customFilter =
    openedFilterColumn?.renderFilter !== undefined &&
    openedFilterType !== null &&
    hasCustomFilterView(openedFilterType, openedFilterColumn)
      ? {
          render: openedFilterColumn.renderFilter,
          actions: getCustomFilterActions(openedFilterColumn.key),
          value: customFilterValue,
          draft: filterPopoverState?.customDraft ? filterPopoverState.customDraft.value : customFilterValue,
          options: usesFilterOptions(openedFilterColumn, openedFilterType)
            ? buildFilterOptions(
                openedColumnUsesAsyncOptions ? asyncSelectOptions.result : collectedSelectOptions,
                openedColumnUsesAsyncOptions ? asyncSelectOptions.retry : undefined,
              )
            : null,
        }
      : null;

  // 変更(lazy-popups): 部品(別チャンク)の読み込み前は描画しません(読み込み完了でシェルごと再描画)。
  const renderedFilterPopover = openedFilterColumn && views ? (
    <views.default
      // 追加(1.3.0 / Solid 版の品質の段 2 R3-2): 列ごとに作り直します(開いたまま別の列へ移ったとき = ツールパネルの ✎ など、
      //   set の候補の検索の文字が前の列のまま残っていた)。
      key={openedFilterColumn.key}
      columnKey={openedFilterColumn.key}
      popoverSlot={popoverSlot}
      themeClassName={portalClassName}
      isOpen={Boolean(filterPopoverState)}
      title={columnTitles?.get(openedFilterColumn.key) ?? (openedFilterColumn.title || openedFilterColumn.key)}
      filterType={openedFilterType ?? 'text'}
      // 追加(stage ②): serverSide では set/select 候補をクライアントが自動収集できないため、
      //   候補空時の空表示文言を出し分けます(filterOptions 指定列は従来どおり候補が出ます)。
      // 変更(async-options): 非同期供給の列では「候補が未指定」文言を出さない(空は本当に空)。
      isServerSide={isServerSide && !openedColumnUsesAsyncOptions}
      draftValue={filterPopoverState?.draftValue ?? ''}
      numberConditionDraft={filterPopoverState?.numberDraft ?? null}
      onNumberConditionDraftChange={handleNumberConditionDraftChange}
      textConditionDraft={filterPopoverState?.textDraft ?? null}
      onTextConditionDraftChange={handleTextConditionDraftChange}
      dateConditionDraft={filterPopoverState?.dateDraft ?? null}
      onDateConditionDraftChange={handleDateConditionDraftChange}
      datePresets={openedDatePresets}
      // 追加(date-input): 公開契約(FilterDateInputContext)の columnKey はここで付与します
      //   (popover は列を知らないため)。未指定はネイティブ input(従来挙動)。
      renderDateInput={
        renderFilterDateInput
          ? (ctx) =>
              renderFilterDateInput({
                ...ctx,
                columnKey: openedFilterColumn.key,
              })
          : undefined
      }
      onComboConditionClear={handleComboConditionClear}
      onComboSelectionClear={handleComboSelectionClear}
      // 追加(1.17.0 / 2 つの条件)
      filterConditions={filterPopoverState?.filterConditions ?? 1}
      secondConditionDraft={filterPopoverState?.second ?? null}
      onSecondConditionAdd={handleSecondConditionAdd}
      onSecondConditionChange={handleSecondConditionChange}
      onSecondConditionRemove={handleSecondConditionRemove}
      comboSummaryText={openedComboSummaryText}
      currentValueText={openedFilterCurrentValueText}
      layout={filterPopoverLayout}
      selectOptions={openedPopoverSelectOptions}
      setSelection={openedSetSelection}
      optionsStatus={openedFilterOptionsStatus}
      optionsProgress={openedFilterOptionsProgress}
      optionsTruncated={openedFilterOptionsTruncated}
      optionsErrorMessage={openedFilterOptionsErrorMessage}
      onOptionsRetry={openedColumnUsesAsyncOptions ? asyncSelectOptions.retry : undefined}
      popoverRef={filterPopoverRef}
      textInputRef={filterTextInputRef}
      selectRef={filterSelectRef}
      onRequestClose={closeColumnFilterPopover}
      onDraftChange={updateFilterPopoverDraft}
      onApply={applyFilterPopoverValue}
      onClear={clearFilterPopoverValue}
      onSetValueToggle={handleSetFilterValueToggle}
      onSetSelectAllChange={handleSetFilterSelectAllChange}
      onSetClear={clearSetFilterPopoverValue}
      onSetReplaceSelection={handleSetFilterReplaceSelection}
      customFilter={customFilter}
    />
  ) : null;

  return renderedFilterPopover;
};

const parts: FilteringParts = {
  createRunner: createGlobalFilteredOrderRunner,
  resolveSync: resolveSyncGlobalFilteredOrder,
  selectResult: selectGlobalFilteredOrderResult,
  createPopover: createFilterPopoverController,
  resolveOpenedColumn: resolveOpenedFilterColumn,
  toGlobalFilterColumns,
  usesRelativeDate: columnFiltersUseRelativeDate,
  resolveRelativeDateKey: resolveRelativeDateFilterKey,
  createAutoTypeResolver: createAutoColumnFilterTypeResolver,
  resolveConditions: resolveColumnFilterConditions,
  warnIgnoredItems: (columns) => {
    warnIgnoredFilterConditions(columns);
    warnIgnoredCustomFilterItems(columns);
  },
  buildEntries: buildFilterManagerEntries,
  buildAddableColumns: buildFilterManagerAddableColumns,
  jump: jumpToColumnFilter,
};

const useFilterOrder = <T extends object,>(args: FilterOrderFeatureArgs<T>) => useFilterOrderHost<T>(args, parts);
const useFilterPopover = <T extends object,>(args: FilterPopoverFeatureArgs<T>) => useFilterPopoverHost<T>(args, parts);
const useFilterManagement = <T extends object,>(args: FilterManagementFeatureArgs<T>) =>
  useFilterManagementHost<T>(args, parts);

export const filteringFeature = {
  createColumnFilterStage,
  createDateRolloverStore,
  resolveRelativeDateFilterKey,
  useFilterOrder,
  useFilterPopover,
  useFilterPopoverViews: useFilterPopoverViewsHost,
  useFilterPopoverContent,
  useFilterManagement,
  // 追加(英語対応): この機能だけが使う文言の既定(シェルが本体の既定に重ねる)。
  localeText: DEFAULT_FILTERING_LOCALE_TEXT,
  FilterChipBar: GridFilterChipBar,
} satisfies GridFeatureParts<'filtering'> as unknown as GridFeature<'filtering'>;