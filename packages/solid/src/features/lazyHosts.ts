// 追加(/lazy の初回を軽くする 2026-12-28): 書かなくても効く機能のうち、シェルが最初に 1 回だけ部品を読む 6 つの器です(中身は
//   features/<名前> を後から読む。React 版の features/lazyHosts と同じ役割)。
//   - 器は表ごとに作り、その表の「読み込み済みの機能」(getPart)から中身を導きます。中身が届いたら、器が返した accessor の値だけが
//     替わります(表は作り直さない)。中身のコントローラや effect は createFeaturePart の memo が持ちます(solid-js の
//     skills/reactivity-diagnostics の PRIMITIVE_IN_EFFECT_CALLBACK「Create them in the compute phase」)。
//   - 届くまで: ボタンや掴み手の場所は最初から出します(届いたときに見出しがずれないように)。列メニュー・フィルターの画面・ツール
//     パネル・列幅の自動調整は、押したら控えて届いたら行います(core controllers/lateCommandQueue)。
//   - 読めなかったとき(isLost): createSpreadsheetGrid で外したときと同じに、入口を出しません(available)。
//   ※ ここから core のコントローラなどの中身を import すると /lazy の最初の JS に入るので、型と小さな部品だけを読みます。
import { createMemo, onCleanup, untrack } from 'solid-js';
import type { ColumnMenuController } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/columnMenuController';
import type { ColumnAutosizeRunnerArgs } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/columnAutosizeRunner';
import { createLateCommandQueue, holdColumnGrip } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/lateCommandQueue';
import { createPendingColumnMenu } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/pendingColumnMenu';
import { createInertDateRolloverStore } from '@ishibashi0112/spreadsheet-grid-core/internal/engine/features';
import { createPendingExcelShortcutCommands } from '@ishibashi0112/spreadsheet-grid-core/internal/engine/pendingExcelShortcutCommands';
import {
  DEFAULT_AGGREGATES_LOCALE_TEXT,
  DEFAULT_COLUMN_MENU_LOCALE_TEXT,
  DEFAULT_FILTERING_LOCALE_TEXT,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextFeatures';
import {
  resolveAvailableToolPanelTabs,
  type ToolPanelTab,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/toolPanelTabs';
import type { ColumnFilterUiType } from '@ishibashi0112/spreadsheet-grid-core/internal/model/gridTypes.unbound';
import type { ColumnMenu, ColumnMenuInputs } from '../primitives/columnMenu';
import { createFeaturePart, featureComponent } from '../primitives/featureSource';
import { onGridMounted } from '../primitives/mountGate';
import type { FilterPopover, FilterPopoverInputs } from '../primitives/filterPopover';
import type { ColumnAutosize } from '../primitives/columnAutosize';
import type { ToolPanel } from '../primitives/toolPanel';
import type { FilterManagementAddableColumn, FilterManagementEntry } from '../view/FilterManagementPanel';
import { createLazyModuleSignal, filterPopoverModule, toolPanelModule } from '../view/lazyPopups';
import type { SolidGridFeatures } from './types';

export const LAZY_HOST_NAMES = [
  'filtering',
  'columnMenu',
  'toolPanel',
  'columnAutosize',
  'columnReorder',
  'selectionAggregates',
] as const;
export type LazyHostName = (typeof LAZY_HOST_NAMES)[number];
export type LazyHosts = { [K in LazyHostName]: NonNullable<SolidGridFeatures[K]> };

const NO_TABS: ToolPanelTab[] = [];
const NO_ENTRIES: FilterManagementEntry[] = [];
const NO_ADDABLE_COLUMNS: FilterManagementAddableColumn[] = [];
const sameTabs = (a: ToolPanelTab[], b: ToolPanelTab[]): boolean =>
  a.length === b.length && a.every((tab, index) => tab === b[index]);

// 中身の ref を、届いた後の中身へつなぐ ref です(届くまでは null)。
const createLateRef = <E,>(read: () => { current: E | null } | undefined): { current: E | null } => ({
  get current() {
    return read()?.current ?? null;
  },
  set current(element) {
    const ref = read();
    if (ref !== undefined) {
      ref.current = element;
    }
  },
});

// 届くまでに押された操作の控えです。中身を作った所で flushWith を呼ぶと、中身のコントローラの最初の update の後に控えを行います
//   (どちらも onGridMounted = onSettled で、作った順に走る。createEffect だと update より先に走り、コントローラがまだ表を
//   知らないので「開く」が捨てられる)。
const createLateQueue = <C,>() => {
  const queue = createLateCommandQueue<C>();
  onCleanup(queue.clear);
  return {
    queue,
    flushWith: (controller: C) => {
      onGridMounted(() => {
        queue.flush(controller);
      });
    },
  };
};

// getPart は読み込み済みの機能の部品(無ければ undefined)、isLost は読めなかったかを、追跡しながら読む関数です。
export const createLazyHosts = (
  getPart: <K extends LazyHostName>(name: K) => SolidGridFeatures[K],
  isLost: (name: LazyHostName) => boolean,
): LazyHosts => ({
  filtering: {
    // 行の絞り込み・日付の見張り(エンジンの部品)は、届いたら機能セットの差し替えで本物になります(lazySpreadsheetGrid)。
    createColumnFilterStage: () => (_rows, order) => order,
    createDateRolloverStore: createInertDateRolloverStore,
    createFilterOrder: (inputs) => {
      const made = createFeaturePart(true, () => getPart('filtering'), (part) => part.createFilterOrder(inputs), 'lateFilterOrder');
      return {
        globalFilteredOrder: createMemo(() => made()?.globalFilteredOrder() ?? inputs.baseOrder()),
        globalFilterStatus: createMemo(() => made()?.globalFilterStatus() ?? 'idle'),
        globalFilterProgress: createMemo(() => made()?.globalFilterProgress() ?? 1),
        relativeDateKey: createMemo(() => made()?.relativeDateKey() ?? ''),
      };
    },
    createFilterPopover: <T extends object>(inputs: FilterPopoverInputs<T>): FilterPopover<T> => {
      const { queue, flushWith } = createLateQueue<FilterPopover<T>>();
      const made = createFeaturePart(
        true,
        () => getPart('filtering'),
        (part) => {
          const popover = part.createFilterPopover(inputs);
          flushWith(popover);
          return popover;
        },
        'lateFilterPopover',
      );
      // 操作(イベントや effect の中)で今の中身を 1 回だけ読む形です。
      const now = () => untrack(made);
      return {
        state: () => made()?.state() ?? null,
        layout: () => made()?.layout() ?? null,
        openedColumn: () => made()?.openedColumn() ?? null,
        openedFilterType: () => made()?.openedFilterType() ?? null,
        isOpen: () => made()?.isOpen() ?? false,
        setPanel: (element) => now()?.setPanel(element),
        panelRef: createLateRef(() => now()?.panelRef),
        textInputRef: createLateRef(() => now()?.textInputRef),
        selectRef: createLateRef(() => now()?.selectRef),
        open: (...args) => {
          const current = now();
          if (current === null) {
            queue.push((late) => late.open(...args));
          } else {
            current.open(...args);
          }
        },
        close: (...args) => {
          const current = now();
          if (current === null) {
            queue.clear();
          } else {
            current.close(...args);
          }
        },
        updateDraft: (...args) => now()?.updateDraft(...args),
        updateNumberDraft: (...args) => now()?.updateNumberDraft(...args),
        updateTextDraft: (...args) => now()?.updateTextDraft(...args),
        updateDateDraft: (...args) => now()?.updateDateDraft(...args),
        updateSecondDraft: (...args) => now()?.updateSecondDraft(...args),
        patchDrafts: (...args) => now()?.patchDrafts(...args),
        updateCustomDraft: (...args) => now()?.updateCustomDraft(...args),
        readState: () => now()?.readState() ?? null,
        resolveColumnFilterType: (column) =>
          made()?.resolveColumnFilterType(column) ??
          (column.filterType === 'auto' ? 'text' : ((column.filterType ?? 'text') as ColumnFilterUiType)),
      };
    },
    FilterPopoverHost: featureComponent(true, () => getPart('filtering')?.FilterPopoverHost),
    createFilterPopoverViews: (options) => createLazyModuleSignal(filterPopoverModule, options, 'filterPopoverViews'),
    createFilterManagement: (inputs) => {
      const made = createFeaturePart(
        true,
        () => getPart('filtering'),
        (part) => part.createFilterManagement(inputs),
        'lateFilterManagement',
      );
      return {
        entries: () => made()?.entries() ?? NO_ENTRIES,
        addableColumns: () => made()?.addableColumns() ?? NO_ADDABLE_COLUMNS,
        jumpToColumnFilter: (columnKey) => untrack(made)?.jumpToColumnFilter(columnKey),
      };
    },
    FilterChipBar: featureComponent(true, () => getPart('filtering')?.FilterChipBar),
    localeText: DEFAULT_FILTERING_LOCALE_TEXT,
  },
  columnMenu: {
    createColumnMenu: <T extends object>(inputs: ColumnMenuInputs<T>): ColumnMenu<T> => {
      const { queue, flushWith } = createLateQueue<ColumnMenuController<T>>();
      const pending = createPendingColumnMenu<T>(queue);
      const made = createFeaturePart(
        true,
        () => getPart('columnMenu'),
        (part) => {
          const menu = part.createColumnMenu(inputs);
          // 控えが使うのは「開く」操作だけです(ColumnMenu はコントローラの操作をそのまま持つ)。
          flushWith(menu as unknown as ColumnMenuController<T>);
          return menu;
        },
        'lateColumnMenu',
      );
      const now = () => untrack(made);
      return {
        available: () => !isLost('columnMenu'),
        openedColumnKey: () => made()?.openedColumnKey() ?? null,
        openedColumn: () => made()?.openedColumn() ?? null,
        layout: () => made()?.layout() ?? null,
        isOpen: () => made()?.isOpen() ?? false,
        panelRef: createLateRef(() => now()?.panelRef),
        openFromButton: (...args) => (now() ?? pending).openFromButton(...args),
        openFromButtonClick: (...args) => (now() ?? pending).openFromButtonClick(...args),
        openFromContextMenu: (...args) => (now() ?? pending).openFromContextMenu(...args),
        openFromKeyboard: (...args) => (now() ?? pending).openFromKeyboard(...args),
        close: (...args) => (now() ?? pending).close(...args),
        isWidthOpen: () => made()?.isWidthOpen() ?? false,
        openWidth: (...args) => now()?.openWidth(...args),
      };
    },
    ColumnMenuPopover: featureComponent(true, () => getPart('columnMenu')?.ColumnMenuPopover),
    localeText: DEFAULT_COLUMN_MENU_LOCALE_TEXT,
  },
  toolPanel: {
    createToolPanel: (inputs) => {
      const { queue, flushWith } = createLateQueue<ToolPanel>();
      const made = createFeaturePart(
        true,
        () => getPart('toolPanel'),
        (part) => {
          const panel = part.createToolPanel(inputs);
          flushWith(panel);
          return panel;
        },
        'lateToolPanel',
      );
      const now = () => untrack(made);
      // タブのボタンの場所は届く前から出します(読めなかったら出さない)。
      const availableTabs = createMemo(
        () =>
          isLost('toolPanel')
            ? NO_TABS
            : resolveAvailableToolPanelTabs({
                canUseFilterTab: inputs.canUseFilterTab(),
                canUseColumnsTab: inputs.canUseColumnsTab(),
                canUseSortTab: inputs.canUseSortTab(),
              }),
        { equals: sameTabs },
      );
      return {
        available: () => !isLost('toolPanel'),
        activeTab: () => made()?.activeTab() ?? null,
        availableTabs,
        layout: () => made()?.layout() ?? null,
        flashTick: () => made()?.flashTick() ?? 0,
        panelRef: createLateRef(() => now()?.panelRef),
        open: (...args) => {
          const current = now();
          if (current === null) {
            queue.push((late) => late.open(...args));
          } else {
            current.open(...args);
          }
        },
        close: (...args) => {
          const current = now();
          if (current === null) {
            queue.clear();
          } else {
            current.close(...args);
          }
        },
        move: (...args) => now()?.move(...args),
      };
    },
    createToolPanelViews: (options) => createLazyModuleSignal(toolPanelModule, options, 'toolPanelViews'),
  },
  columnAutosize: {
    createColumnAutosize: <T extends object>(args: () => ColumnAutosizeRunnerArgs<T>): ColumnAutosize<T> => {
      const { queue, flushWith } = createLateQueue<ColumnAutosize<T>>();
      const made = createFeaturePart(
        true,
        () => getPart('columnAutosize'),
        (part) => {
          const autosize = part.createColumnAutosize(args);
          flushWith(autosize);
          return autosize;
        },
        'lateColumnAutosize',
      );
      return {
        available: () => !isLost('columnAutosize'),
        isAutosizing: () => made()?.isAutosizing() ?? false,
        runAutosize: (columns) => {
          const current = untrack(made);
          if (current !== null) {
            return current.runAutosize(columns);
          }
          queue.push((late) => {
            void late.runAutosize(columns);
          }, true);
          return Promise.resolve();
        },
      };
    },
  },
  columnReorder: {
    createColumnReorder: (args) => {
      // 縦線の要素は届く前に描かれるので控えておき、届いたら渡します。
      const indicators = new Map<'left' | 'center' | 'right', HTMLDivElement>();
      const made = createFeaturePart(
        true,
        () => getPart('columnReorder'),
        (part) => {
          const reorder = part.createColumnReorder(args);
          for (const [pane, element] of indicators) {
            reorder.setIndicator(pane, element);
          }
          return reorder;
        },
        'lateColumnReorder',
      );
      const now = () => untrack(made);
      return {
        available: () => !isLost('columnReorder'),
        onColumnDragHandlePointerDown: (column, event) => {
          const current = now();
          if (current === null) {
            holdColumnGrip(event);
          } else {
            current.onColumnDragHandlePointerDown(column, event);
          }
        },
        onColumnGroupDragHandlePointerDown: (groupKey, pane, event) => {
          const current = now();
          if (current === null) {
            holdColumnGrip(event);
          } else {
            current.onColumnGroupDragHandlePointerDown(groupKey, pane, event);
          }
        },
        setIndicator: (pane, element) => {
          indicators.set(pane, element);
          now()?.setIndicator(pane, element);
        },
        listColumnMoves: (columnKey) => made()?.listColumnMoves(columnKey),
        moveColumn: (...args) => now()?.moveColumn(...args) ?? false,
      };
    },
  },
  selectionAggregates: {
    createSelectionAggregates: (args) => {
      const made = createFeaturePart(
        true,
        () => getPart('selectionAggregates'),
        (part) => part.createSelectionAggregates(args),
        'lateSelectionAggregates',
      );
      return createMemo(() => made()?.() ?? null);
    },
    SelectionAggregates: featureComponent(true, () => getPart('selectionAggregates')?.SelectionAggregates),
    localeText: DEFAULT_AGGREGATES_LOCALE_TEXT,
  },
});

// Excel のキーが届くまでの部品: Ctrl+D / Ctrl+R などを受け止めて、ブラウザの動き(ブックマーク・再読み込み)にしません(値は書かない)。
export const pendingExcelShortcuts: NonNullable<SolidGridFeatures['excelShortcuts']> = {
  createExcelShortcutCommands: createPendingExcelShortcutCommands,
};