/* eslint-disable */
// @ts-nocheck 試作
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
//   機能セットに無い構成では enableColumnFilter / enableGlobalFilter を false として扱い(createSpreadsheetGrid)、
//   行は絞り込みません(代役の useFilterOrder は baseOrder をそのまま返し、ポップオーバーは開かない)。
import { ownValue } from '@ishibashi0112/spreadsheet-grid-core/internal/utils/ownValue';
import { findCardListAnchor } from '@ishibashi0112/spreadsheet-grid-core/internal/utils/cardListAnchor';
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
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
import { computeSinglePaneColumnExtent } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/geometry';
import { GROUP_AUTO_COLUMN_KEY } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/grouping';
import { computeHorizontalScrollTarget } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/scrollTargets';
import { isInsideDetailCardOf } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/detailRow';
import { useController, useControllerLifecycle } from '../../hooks/useController';
import { useGlobalFilteredOrder } from '../../hooks/useGlobalFilteredOrder';
import { useFilterPopoverController } from '../../hooks/useFilterPopoverController';
import { useAsyncSelectOptionsSource } from '../../hooks/useAsyncSelectOptionsSource';
import useColumnSelectOptionsCollector from '../../hooks/useColumnSelectOptionsCollector';
import { filterPopoverModule, useLazyModule, type UseLazyModuleOptions } from '../../view/lazyPopups';
import GridFilterChipBar from '../../view/GridFilterChipBar';
import type { FilterManagementAddableColumn, FilterManagementEntry } from '../../view/FilterManagementPanel';
import type { ColumnFilterUiType, GridColumn } from '../../model/gridTypes';
import type {
  FilterManagementFeatureArgs,
  FilterManagementFeatureResult,
  FilterOrderFeatureArgs,
  FilterOrderFeatureResult,
  FilterPopoverContentFeatureArgs,
  FilterPopoverFeatureArgs,
  FilterPopoverFeatureResult,
  GridFeature,
  GridFeatureParts,
} from '../types';


import { filteringFeature as full } from '../filtering';
import { bindFiltering } from '../basicsHost';
import { createGlobalFilteredOrderRunner, resolveSyncGlobalFilteredOrder, selectGlobalFilteredOrderResult } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/globalFilteredOrder';
import { createFilterPopoverController, resolveOpenedFilterColumn } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/filterPopoverController';
const buildEntries = ({ columns, orderedColumns, columnFilters, groupColumns, localeTexts, columnTitles }) => { const groupColumnKeys = new Set((groupColumns ?? []).map((column: any) => column.key));
    const entries: FilterManagementEntry[] = [];
    const pushEntry = (column: GridColumn<T>, isHidden: boolean, isGrouped = false) => {
      const value = ownValue(columnFilters, column.key);
      if (!value || !isActiveColumnFilterValue(value)) {
        return;
      }
      entries.push({
        columnKey: column.key,
        title: columnTitles?.get(column.key) ?? (column.title || column.key),
        // 変更(preset-opt): dateSet はカスタムプリセットのラベル逆引き用に列のプリセット
        //   構成を渡します(他 kind は未使用のため従来どおり)。
        // 変更(dogfood DU-07): select / set の値はラベルで、数値の条件は列の valueFormatter で出します
        //   (チップバーとフィルターの管理が共有)。
        summaryText: describeColumnFilterValue(value, createColumnFilterDescribeOptions(column, localeTexts)),
        isHidden,
        isGrouped,
      });
    };
    const shownKeys = new Set<string>();
    for (const column of orderedColumns) {
      shownKeys.add(column.key);
      pushEntry(column, false);
    }
    // 変更(1.0 前の最終チェック FC-08 の見直し): 表示から外れている列は visible: false の列だけでなく、グルーピング中の
    //   グループ元列も含めます(グループ元列のフィルターは効くので、出さないと外す手段が無い)。
    // 変更(段階 2 DU-11): グループ元の列は「(グループ化中)」として ✎ で開けます(自動グループ列の見出しの下)。
    for (const column of columns) {
      if (!shownKeys.has(column.key)) {
        const isGrouped = groupColumnKeys.has(column.key);
        pushEntry(column, !isGrouped, isGrouped);
      }
    }
    return entries;
 };
const buildAddable = ({ visibleColumns, columnFilters, groupColumns, localeTexts, columnTitles }) => { const groupColumnKeys = new Set((groupColumns ?? []).map((column: any) => column.key)); return [...visibleColumns, ...(groupColumns ?? [])]
        .filter(
          (column) =>
            Boolean(column.filterType) &&
            !isActiveColumnFilterValue(ownValue(columnFilters, column.key)),
        )
        .map((column) => ({
          key: column.key,
          title: groupColumnKeys.has(column.key)
            ? formatLocaleText((localeTexts as FilteringTexts).groupedColumnTitle, { column: column.title || column.key })
            : (columnTitles?.get(column.key) ?? (column.title || column.key)),
        })); };
const jump = ({ scrollContainerRef, gridRootRef, orderedColumns, paneLayout, leftPaneTotalWidth, centerLeadingWidth, rightPaneTotalWidth, openColumnFilterPopover, groupColumns }, columnKey) => { 
      const el = scrollContainerRef.current;
      // 追加(段階 2 DU-11): グループ元の列は表示から外れているので、自動グループ列へスクロールしてその見出しの下に開きます。
      const groupColumn = groupColumns?.find((candidate) => candidate.key === columnKey);
      const anchorKey = groupColumn ? GROUP_AUTO_COLUMN_KEY : columnKey;
      const colIndex = orderedColumns.findIndex(
        (column) => column.key === anchorKey,
      );
      if (colIndex < 0) {
        return;
      }
      const column = groupColumn ?? orderedColumns[colIndex];
      if (el) {
        const single = computeSinglePaneColumnExtent(paneLayout, colIndex);
        if (single && single.pane === 'center') {
          const target = computeHorizontalScrollTarget({
            cellLeft:
              leftPaneTotalWidth + centerLeadingWidth + single.extent.start,
            cellWidth: single.extent.width,
            leftPaneWidth: leftPaneTotalWidth,
            rightPaneWidth: rightPaneTotalWidth,
            viewportWidth: el.clientWidth,
            currentScrollLeft: el.scrollLeft,
            align: 'auto',
            maxScrollLeft: el.scrollWidth - el.clientWidth,
          });
          if (target !== el.scrollLeft) {
            el.scrollTo({ left: target, behavior: 'auto' });
          }
        }
      }
      const findHeaderCell = (): HTMLElement | null => {
        const root = gridRootRef.current;
        const cells = root?.querySelectorAll<HTMLElement>('[data-ssg-col-key]');
        if (!root || !cells) {
          return null;
        }
        return (
          Array.from(cells).find(
            (cell) =>
              cell.dataset.ssgColKey === anchorKey &&
              // 追加(detail ④): 展開行カード内にネストしたグリッドの同名列は対象外です。
              !isInsideDetailCardOf(root, cell),
          ) ?? null
        );
      };
      const tryOpen = (attempt: number) => {
        // unmount 後の遅延実行ガードです(root が消えていたら何もしません)。
        if (!gridRootRef.current) {
          return;
        }
        const cell = findHeaderCell();
        if (cell === null) {
          // 追加(2.10.0 / カード表示): 列見出しの無い一覧では、待たずに一覧の上へ開きます(光らせる見出しも無い)。
          if (findCardListAnchor(gridRootRef.current) !== null) {
            openColumnFilterPopover(column);
          } else if (attempt < 8) {
            requestAnimationFrame(() => tryOpen(attempt + 1));
          }
          return;
        }
        openColumnFilterPopover(column);
        // ジャンプ先の視認補助フラッシュです。React はヘッダーセルの className prop が
        //   変化したときだけ属性を書き戻すため、直付けクラスは通常アニメ完了まで残ります
        //   (途中で hover 等により書き戻されても視認補助が早く消えるだけで実害なし)。
        cell.classList.remove('ssg-header-cell--jump-flash');
        // 追加(1.0 前の最終チェック FC-29): モーションを止めているときは付けません(CSS でも止める。animationend が来ず残るため)。
        if (cell.closest('.ssg-motion-off') !== null) {
          return;
        }
        // reflow を挟み、連続ジャンプでも再アニメーションさせます。
        void cell.offsetWidth;
        cell.classList.add('ssg-header-cell--jump-flash');
        cell.addEventListener(
          'animationend',
          () => {
            cell.classList.remove('ssg-header-cell--jump-flash');
          },
          { once: true },
        );
      };
      requestAnimationFrame(() => {
        tryOpen(0);
      });
     };
const impl = {
  toGlobalFilterColumns, resolveSync: resolveSyncGlobalFilteredOrder, select: selectGlobalFilteredOrderResult,
  createRunner: () => createGlobalFilteredOrderRunner(), usesRelativeDate: columnFiltersUseRelativeDate, resolveKey: resolveRelativeDateFilterKey,
  createAutoTypeResolver: () => createAutoColumnFilterTypeResolver(), resolveConditions: resolveColumnFilterConditions,
  warnColumns: (c) => { warnIgnoredFilterConditions(c); warnIgnoredCustomFilterItems(c); },
  createPopover: () => createFilterPopoverController(), resolveOpened: resolveOpenedFilterColumn,
  PopoverContent: (args) => full.useFilterPopoverContent(args), buildEntries, buildAddable, jump,
};
export const filteringLate = { ...bindFiltering(impl), createColumnFilterStage, createDateRolloverStore, resolveRelativeDateFilterKey, FilterChipBar: GridFilterChipBar };
