// 変更(非依存化 ③-16): 本体は controllers/filterPopoverController.ts(React 非依存)へ移設し、本 hook は
//   useController で最新 args を渡し、useSyncExternalStore で開閉状態 / ドラフト / 配置を購読する薄い
//   アダプタです。開いている列(openedFilterColumn)は純関数を useMemo で呼びます。返り値の形は従来どおり。
import { useCallback, useMemo, type RefObject } from 'react';
import type { ColumnFilterUiType, ColumnFilterValue, GridColumn } from '../model/gridTypes';
import type {
  createFilterPopoverController,
  FilterPopoverController,
  FilterPopoverLayout,
  resolveOpenedFilterColumn,
} from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/filterPopoverController';
import { LATE_NULL_REF, useLateCommandQueue, useLateController, useLateSnapshot } from './useController';

export type { FilterPopoverLayout } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/filterPopoverController';

type UseFilterPopoverControllerArgs<T extends object> = {
  visibleColumns: GridColumn<T>[];
  columnFilterValues: Record<string, ColumnFilterValue>;
  enableColumnFilter: boolean;
  gridRootRef: RefObject<HTMLDivElement | null>;
  resolveColumnFilterType?: (column: GridColumn<T>) => ColumnFilterUiType;
  // 追加(段階 2 DU-11): ポップオーバーを出す見出しの列 key(グループ元の列は自動グループ列の見出しの下)。
  resolveAnchorColumnKey?: (columnKey: string) => string;
  // 追加(1.17.0 / 2 つの条件): 列に置ける条件の数(列の filterConditions > グリッドの filterConditions)。
  resolveFilterConditions?: (column: GridColumn<T>, filterType: ColumnFilterUiType) => 1 | 2;
};

// 変更(/lazy の初回を軽くする 2026-12-28): コントローラと「開いている列」の関数を引数で受けます(hooks/useColumnMenuController の
//   説明を参照)。届く前に開いたら控えて、届いたら開きます。
export type FilterPopoverParts = {
  createPopover: typeof createFilterPopoverController;
  resolveOpenedColumn: typeof resolveOpenedFilterColumn;
};

const IDLE: ReturnType<FilterPopoverController<object>['getSnapshot']> = { state: null, layout: null };
const getIdle = () => IDLE;
const noop = () => undefined;

export const useFilterPopoverController = <T extends object,>(
  args: UseFilterPopoverControllerArgs<T>,
  parts: FilterPopoverParts | undefined,
) => {
  const controller = useLateController(parts, (part) => part.createPopover<T>(), args);
  const snapshot = useLateSnapshot(controller, getIdle);
  const queue = useLateCommandQueue(controller);
  const openLater = useCallback(
    (column: GridColumn<T>) => {
      queue.push((late) => late.open(column));
    },
    [queue],
  );
  const { visibleColumns } = args;
  const filterPopoverState = snapshot.state;
  const openedFilterColumn = useMemo(
    () => (parts === undefined ? null : parts.resolveOpenedColumn(visibleColumns, filterPopoverState)),
    [parts, visibleColumns, filterPopoverState],
  );
  const filterPopoverLayout: FilterPopoverLayout | null = snapshot.layout;
  return {
    filterPopoverState,
    filterPopoverLayout,
    filterPopoverRef: controller?.panelRef ?? LATE_NULL_REF,
    filterTextInputRef: controller?.textInputRef ?? LATE_NULL_REF,
    filterSelectRef: controller?.selectRef ?? LATE_NULL_REF,
    isFilterPopoverOpen: filterPopoverState !== null,
    openedFilterColumn,
    openedFilterType: filterPopoverState?.filterType ?? null,
    openColumnFilterPopover: controller?.open ?? openLater,
    closeColumnFilterPopover: controller?.close ?? queue.clear,
    updateFilterPopoverDraft: controller?.updateDraft ?? noop,
    updateFilterPopoverNumberDraft: controller?.updateNumberDraft ?? noop,
    updateFilterPopoverTextDraft: controller?.updateTextDraft ?? noop,
    updateFilterPopoverDateDraft: controller?.updateDateDraft ?? noop,
    // 追加(1.17.0 / 2 つの条件)
    updateFilterPopoverSecondDraft: controller?.updateSecondDraft ?? noop,
    patchFilterPopoverDrafts: controller?.patchDrafts ?? noop,
    // 追加(2.5.0 / 列の自前のフィルター画面)
    updateFilterPopoverCustomDraft: controller?.updateCustomDraft ?? noop,
    readFilterPopoverSnapshot: controller?.getSnapshot ?? getIdle,
  };
};

export default useFilterPopoverController;