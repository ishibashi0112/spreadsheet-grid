// 試作: 最初から効く機能のうち、シェルが決まった位置で呼ぶ hook の器(中身は impl で後から受ける)。
import { useCallback, useMemo, useRef, useState, useDeferredValue, useSyncExternalStore, type ComponentProps, type ReactNode } from 'react';
import { useControllerLifecycle, useIsomorphicLayoutEffect, useLateController } from '../hooks/useController';
import { DEFAULT_AGGREGATES_LOCALE_TEXT, DEFAULT_COLUMN_MENU_LOCALE_TEXT, DEFAULT_FILTERING_LOCALE_TEXT } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextFeatures';
import { GROUP_AUTO_COLUMN_KEY } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/grouping';
import { resolveActiveToolPanelTab, resolveAvailableToolPanelTabs } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/toolPanelController';
import { filterPopoverModule, toolPanelModule, useLazyModule, type UseLazyModuleOptions } from '../view/lazyPopups';
import type { ColumnFilterUiType, GridColumn } from '../model/gridTypes';
import type { FilterManagementFeatureArgs, FilterOrderFeatureArgs, FilterPopoverContentFeatureArgs, FilterPopoverFeatureArgs, FilterPopoverFeatureResult, GridShellFeatures, ColumnReorderFeatureArgs, ColumnReorderFeatureResult, ColumnMenuFeatureArgs, ColumnAutosizeFeatureArgs } from './types';
import type { UseSelectionAggregatesArgs } from '../hooks/useSelectionAggregates';
import type { FilterManagementAddableColumn, FilterManagementEntry } from '../view/FilterManagementPanel';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Impl = any;
const noop = () => {};
const subscribeNothing = () => noop;
const useSnap = (controller: Impl, idle: () => unknown): any =>
  useSyncExternalStore(controller?.subscribe ?? subscribeNothing, controller?.getSnapshot ?? idle, controller?.getSnapshot ?? idle);
const useQueued = (controller: Impl, name: string) => {
  // 届く前に押された操作は 1 つだけ控え、届いたら行う。
  const pending = useRef<unknown[] | null>(null);
  const run = useCallback((...args: any[]) => {
    if (controller === null) pending.current = args;
    else controller[name](...args);
  }, [controller, name]);
  useIsomorphicLayoutEffect(() => {
    if (controller !== null && pending.current !== null) {
      const args = pending.current;
      pending.current = null;
      controller[name](...args);
    }
  }, [controller, name]);
  return run;
};

// ── 列メニュー
const MENU_IDLE = { columnKey: null, layout: null };
const menuIdle = () => MENU_IDLE;
const NULL_REF = { current: null };
export const useColumnMenuHost = <T extends object,>(args: ColumnMenuFeatureArgs<T>, impl: Impl): any => {
  const controller = useLateController(impl, (part: Impl) => part.create(), args) as Impl;
  const snapshot = useSnap(controller, menuIdle);
  const openedKey = snapshot.columnKey;
  const { visibleColumns } = args;
  const openedMenuColumn = useMemo(() => (openedKey ? (visibleColumns.find((c) => c.key === openedKey) ?? null) : null), [openedKey, visibleColumns]);
  const keyboard = useQueued(controller, 'openFromKeyboard');
  // 届く前に押したボタンは、イベントの相手(currentTarget)を先に取り出して控える。
  const early = useCallback((column: any, event: any) => {
    event.preventDefault();
    event.stopPropagation();
    keyboard(column, event.currentTarget);
  }, [keyboard]);
  return {
    available: true,
    columnMenuLayout: snapshot.layout,
    columnMenuRef: controller?.panelRef ?? NULL_REF,
    isColumnMenuOpen: openedKey !== null,
    openedMenuColumnKey: openedKey,
    openedMenuColumn,
    openColumnMenuFromButton: controller?.openFromButton ?? early,
    openColumnMenuFromButtonClick: controller?.openFromButtonClick ?? early,
    openColumnMenuFromContextMenu: controller?.openFromContextMenu ?? noop,
    openColumnMenuFromKeyboard: keyboard,
    closeColumnMenu: controller?.close ?? noop,
  };
};

// ── 列幅の自動調整
const falseSnap = () => false;
export const useColumnAutosizeHost = <T extends object,>(args: ColumnAutosizeFeatureArgs<T>, impl: Impl): any => {
  const runner = useLateController(impl, (part: Impl) => part.create(), args) as Impl;
  const isAutosizing = useSnap(runner, falseSnap);
  return { available: true, isAutosizing, runAutosize: useQueued(runner, 'runAutosize') };
};

// ── 列の並べ替え
export const useColumnReorderHost = <T extends object,>(args: ColumnReorderFeatureArgs<T>, impl: Impl): ColumnReorderFeatureResult<T> => {
  const leftIndicatorRef = useRef<HTMLDivElement | null>(null);
  const centerIndicatorRef = useRef<HTMLDivElement | null>(null);
  const rightIndicatorRef = useRef<HTMLDivElement | null>(null);
  const controller = useLateController(impl, (part: Impl) => part.create(), { ...args, leftIndicatorRef, centerIndicatorRef, rightIndicatorRef }) as Impl;
  const { paneLayout } = args;
  useIsomorphicLayoutEffect(() => {
    controller?.applyReorderSettle();
  }, [paneLayout, controller]);
  return {
    onColumnDragHandlePointerDown: controller?.onColumnDragHandlePointerDown ?? noop,
    onColumnGroupDragHandlePointerDown: controller?.onColumnGroupDragHandlePointerDown ?? noop,
    renderDropIndicator: (pane, style) => (
      <div ref={pane === 'left' ? leftIndicatorRef : pane === 'center' ? centerIndicatorRef : rightIndicatorRef} className="ssg-col-drop-indicator" style={style} />
    ),
  };
};

// ── 選択範囲の集計
const nullSnap = () => null;
export const useSelectionAggregatesHost = <T extends object,>(args: UseSelectionAggregatesArgs<T>, impl: Impl): any => {
  const { enabled, selection, viewRowCount, orderedColumns, rowModel, extraSelections, multiRange } = args;
  const stabilize = useMemo(() => impl?.createStabilizer(), [impl]);
  const target = useMemo(
    () => (impl === undefined ? null : stabilize(impl.resolveTarget({ enabled, selection, viewRowCount, orderedColumns, extraSelections, multiRange }))),
    [impl, stabilize, enabled, selection, viewRowCount, orderedColumns, extraSelections, multiRange],
  );
  const key = useMemo(() => ({ rowModel, target }), [rowModel, target]);
  const syncResult = useMemo(() => (impl === undefined ? null : impl.resolveSync(key)), [impl, key]);
  const runner = useLateController(impl, (part: Impl) => part.create(), { ...key, needsAsync: syncResult === undefined }) as Impl;
  const snapshot = useSnap(runner, nullSnap);
  return useMemo(() => (impl === undefined || runner === null ? null : impl.select(syncResult, snapshot, key)), [impl, runner, syncResult, snapshot, key]);
};

// ── フィルター
export const useFilterOrderHost = <T extends object,>(args: FilterOrderFeatureArgs<T>, impl: Impl): any => {
  const { rows, baseOrder, visibleColumns, effectiveColumns, globalFilterText, globalFilterMatch, globalFilterUrgent, globalFilterEnabled, columnFilterEnabled, columnFilters, deferredColumnFilters, advancedFilter = null, deferredAdvancedFilter = null, manualFiltering, isServerSide, dateRollover } = args;
  const columns = useMemo(() => (impl === undefined ? visibleColumns : impl.toGlobalFilterColumns(visibleColumns, globalFilterMatch)), [impl, visibleColumns, globalFilterMatch]);
  const laggingText = useDeferredValue(globalFilterText);
  const text = globalFilterUrgent ? globalFilterText : laggingText;
  const needle = text.trim().toLowerCase();
  const enabled = globalFilterEnabled && !manualFiltering;
  const key = useMemo(() => ({ rows, baseOrder, columns, needle }), [rows, baseOrder, columns, needle]);
  const syncResult = useMemo(
    () => (impl === undefined ? { order: baseOrder, status: 'idle', progress: 1 } : impl.resolveSync(key, text, enabled)),
    [impl, baseOrder, key, text, enabled],
  );
  const runner = useLateController(impl, (part: Impl) => part.createRunner(), { ...key, needsAsync: syncResult === null }) as Impl;
  const snapshot = useSnap(runner, nullSnap);
  const result = impl === undefined || runner === null ? syncResult : impl.select(syncResult, snapshot, key);
  const active = useMemo(
    () => impl !== undefined && (isServerSide ? columnFilterEnabled && impl.usesRelativeDate(columnFilters, advancedFilter) : !manualFiltering && impl.usesRelativeDate(deferredColumnFilters, deferredAdvancedFilter)),
    [impl, isServerSide, columnFilterEnabled, columnFilters, advancedFilter, manualFiltering, deferredColumnFilters, deferredAdvancedFilter],
  );
  useControllerLifecycle(dateRollover, { active });
  const today = useSyncExternalStore(dateRollover.subscribe, dateRollover.getSnapshot, dateRollover.getSnapshot);
  const relativeDateKey = useMemo(
    () => (active ? impl.resolveKey(effectiveColumns, isServerSide ? columnFilters : deferredColumnFilters, today, isServerSide ? advancedFilter : deferredAdvancedFilter) : ''),
    [impl, active, effectiveColumns, isServerSide, columnFilters, deferredColumnFilters, advancedFilter, deferredAdvancedFilter, today],
  );
  return { globalFilteredOrder: result.order, globalFilterStatus: result.status, globalFilterProgress: result.progress, relativeDateKey };
};

const POPOVER_IDLE = { state: null, layout: null };
const popoverIdle = () => POPOVER_IDLE;
export const useFilterPopoverHost = <T extends object,>(args: FilterPopoverFeatureArgs<T>, impl: Impl): FilterPopoverFeatureResult<T> => {
  const { visibleColumns, columnFilters, columnFilterEnabled, gridRootRef, isServerSide, rows, isLabelRow, groupColumns, filterConditions } = args;
  const autoType = useMemo(() => impl?.createAutoTypeResolver(), [impl]);
  const resolveAuto = useCallback(
    (column: GridColumn<T>): ColumnFilterUiType => autoType === undefined ? 'text' : autoType(column, { columnFilters, isServerSide, rows, isLabelRow }),
    [autoType, columnFilters, isServerSide, rows, isLabelRow],
  );
  const resolveColumnFilterType = useCallback(
    (column: GridColumn<T>): ColumnFilterUiType => column.filterType === 'auto' ? resolveAuto(column) : ((column.filterType ?? 'text') as ColumnFilterUiType),
    [resolveAuto],
  );
  const resolveFilterConditions = useCallback(
    (column: GridColumn<T>, type: ColumnFilterUiType) => impl?.resolveConditions(type, column.filterConditions, filterConditions) ?? 1,
    [impl, filterConditions],
  );
  useIsomorphicLayoutEffect(() => { impl?.warnColumns(visibleColumns); }, [impl, visibleColumns]);
  const popoverColumns = useMemo(() => (groupColumns && groupColumns.length > 0 ? [...visibleColumns, ...groupColumns] : visibleColumns), [visibleColumns, groupColumns]);
  const resolveAnchorColumnKey = useCallback(
    (key: string) => (groupColumns?.some((column) => column.key === key) === true ? GROUP_AUTO_COLUMN_KEY : key),
    [groupColumns],
  );
  const controller = useLateController(impl, (part: Impl) => part.createPopover(), {
    visibleColumns: popoverColumns, columnFilterValues: columnFilters, enableColumnFilter: columnFilterEnabled, gridRootRef,
    resolveColumnFilterType: resolveAuto, resolveAnchorColumnKey, resolveFilterConditions,
  }) as Impl;
  const snapshot = useSnap(controller, popoverIdle);
  const state = snapshot.state;
  const openedFilterColumn = useMemo(() => (state === null ? null : impl.resolveOpened(popoverColumns, state)), [impl, popoverColumns, state]);
  const open = useQueued(controller, 'open');
  return {
    filterPopoverState: state,
    filterPopoverLayout: snapshot.layout,
    filterPopoverRef: controller?.panelRef ?? NULL_REF,
    filterTextInputRef: controller?.textInputRef ?? NULL_REF,
    filterSelectRef: controller?.selectRef ?? NULL_REF,
    isFilterPopoverOpen: state !== null,
    openedFilterColumn,
    openedFilterType: state?.filterType ?? null,
    openColumnFilterPopover: open,
    closeColumnFilterPopover: controller?.close ?? noop,
    updateFilterPopoverDraft: controller?.updateDraft ?? noop,
    updateFilterPopoverNumberDraft: controller?.updateNumberDraft ?? noop,
    updateFilterPopoverTextDraft: controller?.updateTextDraft ?? noop,
    updateFilterPopoverDateDraft: controller?.updateDateDraft ?? noop,
    updateFilterPopoverSecondDraft: controller?.updateSecondDraft ?? noop,
    patchFilterPopoverDrafts: controller?.patchDrafts ?? noop,
    updateFilterPopoverCustomDraft: controller?.updateCustomDraft ?? noop,
    readFilterPopoverSnapshot: controller?.getSnapshot ?? popoverIdle,
    resolveColumnFilterType,
  } as FilterPopoverFeatureResult<T>;
};
export const useFilterPopoverViewsHost = (options: UseLazyModuleOptions) => useLazyModule(filterPopoverModule, options);
export const useFilterPopoverContentHost = <T extends object,>(args: FilterPopoverContentFeatureArgs<T>, impl: Impl): ReactNode => {
  const Content = impl?.PopoverContent;
  return Content !== undefined && args.filterPopover.openedFilterColumn !== null ? <Content {...args} /> : null;
};
const NO_ENTRIES: FilterManagementEntry[] = [];
const NO_ADDABLE: FilterManagementAddableColumn[] = [];
export const useFilterManagementHost = <T extends object,>(args: FilterManagementFeatureArgs<T>, impl: Impl) => {
  const { columns, orderedColumns, visibleColumns, columnFilters, scrollContainerRef, gridRootRef, paneLayout, leftPaneTotalWidth, centerLeadingWidth, rightPaneTotalWidth, openColumnFilterPopover, groupColumns, localeTexts, columnTitles } = args;
  const filterManagerEntries = useMemo<FilterManagementEntry[]>(
    () => impl?.buildEntries({ columns, orderedColumns, columnFilters, groupColumns, localeTexts, columnTitles }) ?? NO_ENTRIES,
    [impl, columns, orderedColumns, columnFilters, groupColumns, localeTexts, columnTitles],
  );
  const filterManagerAddableColumns = useMemo<FilterManagementAddableColumn[]>(
    () => impl?.buildAddable({ visibleColumns, columnFilters, groupColumns, localeTexts, columnTitles }) ?? NO_ADDABLE,
    [impl, visibleColumns, columnFilters, groupColumns, localeTexts, columnTitles],
  );
  const jumpToColumnFilter = useCallback(
    (columnKey: string) => impl?.jump({ scrollContainerRef, gridRootRef, orderedColumns, paneLayout, leftPaneTotalWidth, centerLeadingWidth, rightPaneTotalWidth, openColumnFilterPopover, groupColumns }, columnKey),
    [impl, scrollContainerRef, gridRootRef, orderedColumns, paneLayout, leftPaneTotalWidth, centerLeadingWidth, rightPaneTotalWidth, openColumnFilterPopover, groupColumns],
  );
  return { filterManagerEntries, filterManagerAddableColumns, jumpToColumnFilter };
};

// ── ツールパネル
const PANEL_IDLE = { requestedTab: null, layout: null, flashTick: 0 };
const panelIdle = () => PANEL_IDLE;
export const useToolPanelHost = (args: any, impl: Impl): any => {
  const controller = useLateController(impl, (part: Impl) => part.create(), args) as Impl;
  const snapshot = useSnap(controller, panelIdle);
  const { canUseFilterTab, canUseColumnsTab, canUseSortTab } = args;
  const availableToolPanelTabs = useMemo(() => resolveAvailableToolPanelTabs({ canUseFilterTab, canUseColumnsTab, canUseSortTab }), [canUseFilterTab, canUseColumnsTab, canUseSortTab]);
  return {
    available: true,
    activeToolPanelTab: resolveActiveToolPanelTab(snapshot.requestedTab, availableToolPanelTabs),
    availableToolPanelTabs,
    toolPanelLayout: snapshot.layout,
    toolPanelFlashTick: snapshot.flashTick,
    toolPanelRef: controller?.panelRef ?? NULL_REF,
    openToolPanel: useQueued(controller, 'open'),
    closeToolPanel: controller?.close ?? noop,
    moveToolPanel: controller?.move ?? noop,
  };
};
export const useToolPanelViewsHost = (options: UseLazyModuleOptions) => useLazyModule(toolPanelModule, options);

const Nothing = (_props: ComponentProps<any>) => null;
export const bindFiltering = (impl: Impl) => ({
  useFilterOrder: (args: Impl) => useFilterOrderHost(args, impl),
  useFilterPopover: (args: Impl) => useFilterPopoverHost(args, impl),
  useFilterPopoverViews: useFilterPopoverViewsHost,
  useFilterPopoverContent: (args: Impl) => useFilterPopoverContentHost(args, impl),
  useFilterManagement: (args: Impl) => useFilterManagementHost(args, impl),
  localeText: DEFAULT_FILTERING_LOCALE_TEXT,
});
const inertStore = { update: noop, getSnapshot: () => '', subscribe: subscribeNothing, dispose: noop };
export const BASIC_HOSTS = {
  toolPanel: { useToolPanel: (args: Impl) => useToolPanelHost(args, undefined), useToolPanelViews: useToolPanelViewsHost },
  filtering: {
    ...bindFiltering(undefined),
    createColumnFilterStage: () => (_rows: unknown, order: unknown) => order,
    createDateRolloverStore: () => inertStore,
    resolveRelativeDateFilterKey: () => '',
    FilterChipBar: Nothing,
  },
  columnMenu: { useColumnMenu: (args: Impl) => useColumnMenuHost(args, undefined), ColumnMenuPopover: Nothing, localeText: DEFAULT_COLUMN_MENU_LOCALE_TEXT },
  columnAutosize: { useColumnAutosize: (args: Impl) => useColumnAutosizeHost(args, undefined) },
  columnReorder: { useColumnReorder: (args: Impl) => useColumnReorderHost(args, undefined) },
  selectionAggregates: { useSelectionAggregates: (args: Impl) => useSelectionAggregatesHost(args, undefined), SelectionAggregates: Nothing, localeText: DEFAULT_AGGREGATES_LOCALE_TEXT },
} as unknown as Pick<GridShellFeatures, 'toolPanel' | 'filtering' | 'columnMenu' | 'columnAutosize' | 'columnReorder' | 'selectionAggregates'>;
void useState;
