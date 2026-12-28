// 分離(/lazy の初回を軽くする 2026-12-28): フィルターの hook の本体(行の絞り込み・ポップオーバーの開閉・適用中の一覧)です。
//   全部入りと /lite は中身(FilteringParts)を最初から渡し(features/filtering)、/lazy は届くまで undefined のまま同じ hook を
//   呼びます(行はそのまま・ポップオーバーは押したら控えて届いたら開く)。hook の数と順番は parts の有無で変わりません。
//   core からは型と、小さな部品だけを読みます(ここから中身を import すると /lazy の最初の JS に入る)。
import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import type { resolveRelativeDateFilterKey, columnFiltersUseRelativeDate, toGlobalFilterColumns } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/filtering';
import type { createAutoColumnFilterTypeResolver } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/autoFilterType';
import type { resolveColumnFilterConditions } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/columnFilterConditions';
import { GROUP_AUTO_COLUMN_KEY } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/grouping';
import { useControllerLifecycle, useLateValue } from '../hooks/useController';
import { useGlobalFilteredOrder, type GlobalFilteredOrderParts } from '../hooks/useGlobalFilteredOrder';
import { useFilterPopoverController, type FilterPopoverParts } from '../hooks/useFilterPopoverController';
import { filterPopoverModule, useLazyModule, type UseLazyModuleOptions } from '../view/lazyPopups';
import type { FilterManagementAddableColumn, FilterManagementEntry } from '../view/FilterManagementPanel';
import type { ColumnFilterUiType, GridColumn } from '../model/gridTypes';
import type { buildFilterManagerAddableColumns, buildFilterManagerEntries, jumpToColumnFilter } from './filterManagement';
import type {
  FilterManagementFeatureArgs,
  FilterManagementFeatureResult,
  FilterOrderFeatureArgs,
  FilterOrderFeatureResult,
  FilterPopoverFeatureArgs,
  FilterPopoverFeatureResult,
} from './types';

export type FilteringParts = GlobalFilteredOrderParts &
  FilterPopoverParts & {
    toGlobalFilterColumns: typeof toGlobalFilterColumns;
    usesRelativeDate: typeof columnFiltersUseRelativeDate;
    resolveRelativeDateKey: typeof resolveRelativeDateFilterKey;
    createAutoTypeResolver: typeof createAutoColumnFilterTypeResolver;
    resolveConditions: typeof resolveColumnFilterConditions;
    // 効かない項目を開発時に知らせる(本番では何もしない)。
    warnIgnoredItems: <T extends object>(columns: readonly GridColumn<T>[]) => void;
    buildEntries: typeof buildFilterManagerEntries;
    buildAddableColumns: typeof buildFilterManagerAddableColumns;
    jump: typeof jumpToColumnFilter;
  };

export const useFilterOrderHost = <T extends object,>(
  {
  rows,
  baseOrder,
  visibleColumns,
  effectiveColumns,
  globalFilterText,
  globalFilterMatch,
  globalFilterUrgent,
  globalFilterEnabled,
  columnFilterEnabled,
  columnFilters,
  deferredColumnFilters,
  advancedFilter = null,
  deferredAdvancedFilter = null,
  manualFiltering,
  isServerSide,
  dateRollover,
}: FilterOrderFeatureArgs<T>,
  parts: FilteringParts | undefined,
): FilterOrderFeatureResult => {
  // 追加(1.1.0 / 2026-11-09 実アプリの総点検 AP-08): 'display' / 'both' では valueFormatter の画面の文字でも照らし合わせます
  //   (core logic/filtering の toGlobalFilterColumns。'value' と valueFormatter の無い表は列の参照も同じ = 結果の控えが続く)。
  const globalFilterColumns = useMemo(
    () => (parts === undefined ? visibleColumns : parts.toGlobalFilterColumns(visibleColumns, globalFilterMatch)),
    [parts, visibleColumns, globalFilterMatch],
  );
  // 変更(F-async): globalFilteredOrder の同期 useMemo を時間分割フックへ差し替えます。
  //   返り値の order は「現在表示すべきビュー順」で、計算中は前回確定 order を維持します
  //   (= 下流 columnFiltered / sorted / rowModel は order 参照が安定する限りスキップ＝
  //   進捗 tick では本体行は再描画されず、トップバーの進捗表示だけが更新されます)。
  //   status / progress は下のバーコンテキストへ渡してローディング表示に使います。
  const {
    order: globalFilteredOrder,
    status: globalFilterStatus,
    progress: globalFilterProgress,
  } = useGlobalFilteredOrder({
    rows,
    baseOrder,
    columns: globalFilterColumns,
    globalText: globalFilterText,
    // 追加(dogfood DF-18): applyState で入れた検索は遅らせずに評価します。
    urgent: globalFilterUrgent,
    // 変更(manual-mode): 手動フィルターでは走らせない(order は baseOrder のまま)。
    enabled: globalFilterEnabled && !manualFiltering,
  }, parts);

  // 追加(監査 L-15): 相対日付プリセット(今日 / 今月 / 過去 30 日 / カスタム)の基準日。プリセットを含む列フィルターが
  //   掛かっている間だけ日付の変わり目を見張り(controllers/dateRolloverStore)、基準日で解決した範囲のキー
  //   (resolveRelativeDateFilterKey)を行パイプラインの入力に足します。日付が変わって範囲も変わると、clientSide は
  //   列フィルターを評価し直し、serverSide は queryKey が変わって取り直します(「今月」の月内など範囲が同じなら何もしない)。
  //   手動フィルター(manualFiltering)では行を絞り込まないため見張りません。
  // 変更(1.21.0): 詳細フィルターの日付のプリセットも見ます(効いていなければ null)。
  const relativeDateFilterActive = useMemo(
    () =>
      parts !== undefined &&
      (isServerSide
        ? columnFilterEnabled && parts.usesRelativeDate(columnFilters, advancedFilter)
        : !manualFiltering && parts.usesRelativeDate(deferredColumnFilters, deferredAdvancedFilter)),
    [
      parts,
      isServerSide,
      columnFilterEnabled,
      columnFilters,
      advancedFilter,
      manualFiltering,
      deferredColumnFilters,
      deferredAdvancedFilter,
    ],
  );
  useControllerLifecycle(dateRollover, { active: relativeDateFilterActive });
  const relativeDateSnapshot = useSyncExternalStore(
    dateRollover.subscribe,
    dateRollover.getSnapshot,
    dateRollover.getSnapshot,
  );
  const relativeDateKey = useMemo(
    () =>
      relativeDateFilterActive && parts !== undefined
        ? parts.resolveRelativeDateKey(
            effectiveColumns,
            isServerSide ? columnFilters : deferredColumnFilters,
            relativeDateSnapshot,
            isServerSide ? advancedFilter : deferredAdvancedFilter,
          )
        : '',
    [
      parts,
      relativeDateFilterActive,
      effectiveColumns,
      isServerSide,
      columnFilters,
      deferredColumnFilters,
      advancedFilter,
      deferredAdvancedFilter,
      relativeDateSnapshot,
    ],
  );

  return { globalFilteredOrder, globalFilterStatus, globalFilterProgress, relativeDateKey };
};

export const useFilterPopoverHost = <T extends object,>(
  {
  visibleColumns,
  columnFilters,
  columnFilterEnabled,
  gridRootRef,
  isServerSide,
  rows,
  isLabelRow,
  groupColumns,
  filterConditions,
}: FilterPopoverFeatureArgs<T>,
  parts: FilteringParts | undefined,
): FilterPopoverFeatureResult<T> => {
  // 追加(filter-ext E): filterType: 'auto' の列の種類を決める所です(列キー → 種類の控えを持つ)。
  //   合意仕様「初回オープン時に推定して以後固定」を担保します。行の追加 / 編集で推定が揺れると、適用済み記述子(kind)と
  //   UI が食い違うためです。判定材料が無かった回(conclusive=false: まだ行が空 等)は控えず、次回再推定します。
  // 変更(1.17.0 / 見出しのフィルター欄): 本体は core logic/autoFilterType(見出しのフィルター欄と控えを共有する)。
  //   優先順位: 適用済み記述子の kind > 控え > editor ヒント / 値サンプリング。
  const autoFilterTypeResolver = useLateValue(parts, (part) => part.createAutoTypeResolver<T>());
  const resolveAutoColumnFilterType = useCallback(
    (column: GridColumn<T>): ColumnFilterUiType =>
      autoFilterTypeResolver === null
        ? 'text'
        : autoFilterTypeResolver(column, { columnFilters, isServerSide, rows, isLabelRow }),
    [autoFilterTypeResolver, columnFilters, isServerSide, rows, isLabelRow],
  );
  // 'auto' 以外の列はそのまま(見出しのフィルター欄が列ごとに呼ぶ)。
  const resolveColumnFilterType = useCallback(
    (column: GridColumn<T>): ColumnFilterUiType =>
      column.filterType === 'auto' ? resolveAutoColumnFilterType(column) : ((column.filterType ?? 'text') as ColumnFilterUiType),
    [resolveAutoColumnFilterType],
  );
  // 追加(1.17.0 / 2 つの条件): 列に置ける条件の数(列の filterConditions > グリッドの filterConditions。select / set / custom は 1)。
  const resolveFilterConditions = useCallback(
    (column: GridColumn<T>, filterType: ColumnFilterUiType) =>
      parts === undefined ? 1 : parts.resolveConditions(filterType, column.filterConditions, filterConditions),
    [parts, filterConditions],
  );
  // select / set / custom の列の filterConditions: 2 は効かないことを開発時に列ごとに 1 回だけ知らせます(本番では何もしない)。
  useEffect(() => {
    parts?.warnIgnoredItems(visibleColumns);
  }, [parts, visibleColumns]);

  // 追加(段階 2 DU-11): 行グルーピング中はグループ元の列も開けます(表示から外れているので、自動グループ列の見出しの下に出す)。
  const popoverColumns = useMemo(
    () => (groupColumns && groupColumns.length > 0 ? [...visibleColumns, ...groupColumns] : visibleColumns),
    [visibleColumns, groupColumns],
  );
  const resolveAnchorColumnKey = useCallback(
    (columnKey: string) =>
      groupColumns?.some((column) => column.key === columnKey) === true ? GROUP_AUTO_COLUMN_KEY : columnKey,
    [groupColumns],
  );

  const controller = useFilterPopoverController({
    visibleColumns: popoverColumns,
    columnFilterValues: columnFilters,
    enableColumnFilter: columnFilterEnabled,
    gridRootRef,
    resolveColumnFilterType: resolveAutoColumnFilterType,
    resolveAnchorColumnKey,
    resolveFilterConditions,
  }, parts);
  return { ...controller, resolveColumnFilterType };
};

export const useFilterPopoverViewsHost = (options: UseLazyModuleOptions) => useLazyModule(filterPopoverModule, options);

const NO_ENTRIES: FilterManagementEntry[] = [];
const NO_ADDABLE_COLUMNS: FilterManagementAddableColumn[] = [];

export const useFilterManagementHost = <T extends object,>(
  args: FilterManagementFeatureArgs<T>,
  parts: FilteringParts | undefined,
): FilterManagementFeatureResult => {
  const {
    columns,
    orderedColumns,
    visibleColumns,
    columnFilters,
    scrollContainerRef,
    gridRootRef,
    paneLayout,
    leftPaneTotalWidth,
    centerLeadingWidth,
    rightPaneTotalWidth,
    openColumnFilterPopover,
    groupColumns,
    localeTexts,
    columnTitles,
  } = args;
  const filterManagerEntries = useMemo(
    () =>
      parts === undefined
        ? NO_ENTRIES
        : parts.buildEntries({ columns, orderedColumns, columnFilters, groupColumns, localeTexts, columnTitles }),
    [parts, columnFilters, columns, orderedColumns, groupColumns, localeTexts, columnTitles],
  );
  const filterManagerAddableColumns = useMemo(
    () =>
      parts === undefined
        ? NO_ADDABLE_COLUMNS
        : parts.buildAddableColumns({ visibleColumns, columnFilters, groupColumns, localeTexts, columnTitles }),
    [parts, columnFilters, visibleColumns, groupColumns, localeTexts, columnTitles],
  );
  const jumpToColumnFilter = useCallback(
    (columnKey: string) => {
      parts?.jump(
        {
          scrollContainerRef,
          gridRootRef,
          orderedColumns,
          groupColumns,
          paneLayout,
          leftPaneTotalWidth,
          centerLeadingWidth,
          rightPaneTotalWidth,
          openColumnFilterPopover,
        },
        columnKey,
      );
    },
    [
      parts,
      gridRootRef,
      scrollContainerRef,
      openColumnFilterPopover,
      orderedColumns,
      groupColumns,
      paneLayout,
      leftPaneTotalWidth,
      centerLeadingWidth,
      rightPaneTotalWidth,
    ],
  );
  return { filterManagerEntries, filterManagerAddableColumns, jumpToColumnFilter };
};