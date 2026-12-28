// 追加(/lazy の初回を軽くする 2026-12-28): 書かなくても効く機能のうち、シェルが決まった位置で hook を呼ぶ 6 つの器です(中身は
//   features/<名前> を後から読む)。中身つきの部品と同じ hook を同じ順番で呼ぶので、届いたら表を作り直さずに差し替えられます。
//   - 届くまで(pending): ボタンや掴み手の場所は最初から出します(届いたときに見出しがずれないように)。列メニュー・フィルターの画面・
//     ツールパネルは、押したら控えて届いたら開きます。
//   - 読めなかったとき(lost): /lite で外したときと同じに、入口を出しません(hook は同じだけ呼ぶ)。
//   ※ ここから core のコントローラなどの中身を import すると /lazy の最初の JS に入るので、型と小さな部品だけを読みます。
import { createInertDateRolloverStore } from '@ishibashi0112/spreadsheet-grid-core/internal/engine/features';
import { createPendingExcelShortcutCommands } from '@ishibashi0112/spreadsheet-grid-core/internal/engine/pendingExcelShortcutCommands';
import {
  DEFAULT_AGGREGATES_LOCALE_TEXT,
  DEFAULT_COLUMN_MENU_LOCALE_TEXT,
  DEFAULT_FILTERING_LOCALE_TEXT,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextFeatures';
import { useColumnAutosizeRunner } from '../hooks/useColumnAutosizeRunner';
import { useColumnMenuController } from '../hooks/useColumnMenuController';
import { useSelectionAggregates } from '../hooks/useSelectionAggregates';
import { useToolPanelController } from '../hooks/useToolPanelController';
import { toolPanelModule, useLazyModule } from '../view/lazyPopups';
import { useColumnReorderHost } from './columnReorderHost';
import {
  useFilterManagementHost,
  useFilterOrderHost,
  useFilterPopoverHost,
  useFilterPopoverViewsHost,
} from './filteringHost';
import type { GridShellFeatures, ReactGridFeatures } from './types';

type LazyHosts = Pick<
  GridShellFeatures,
  'filtering' | 'columnMenu' | 'toolPanel' | 'columnAutosize' | 'columnReorder' | 'selectionAggregates'
>;
export type LazyHostName = keyof LazyHosts;

const renderNothing = () => null;

const createLazyHosts = (available: boolean): LazyHosts => ({
  filtering: {
    createColumnFilterStage: () => (_rows, order) => order,
    createDateRolloverStore: createInertDateRolloverStore,
    useFilterOrder: (args) => ({ ...useFilterOrderHost(args, undefined), available }),
    useFilterPopover: (args) => useFilterPopoverHost(args, undefined),
    useFilterPopoverViews: useFilterPopoverViewsHost,
    useFilterPopoverContent: renderNothing,
    useFilterManagement: (args) => useFilterManagementHost(args, undefined),
    FilterChipBar: renderNothing,
    localeText: DEFAULT_FILTERING_LOCALE_TEXT,
  },
  columnMenu: {
    useColumnMenu: (args) => ({ ...useColumnMenuController(args, undefined), available }),
    ColumnMenuPopover: renderNothing,
    localeText: DEFAULT_COLUMN_MENU_LOCALE_TEXT,
  },
  toolPanel: {
    useToolPanel: (args) => ({ ...useToolPanelController(args, undefined), available }),
    useToolPanelViews: (options) => useLazyModule(toolPanelModule, options),
  },
  columnAutosize: {
    useColumnAutosize: (args) => ({ ...useColumnAutosizeRunner(args, undefined), available }),
  },
  columnReorder: {
    useColumnReorder: (args) => {
      const result = useColumnReorderHost(args, undefined);
      return available
        ? result
        : { ...result, onColumnDragHandlePointerDown: undefined, onColumnGroupDragHandlePointerDown: undefined };
    },
  },
  selectionAggregates: {
    useSelectionAggregates: (args) => useSelectionAggregates(args, undefined),
    SelectionAggregates: renderNothing,
    localeText: DEFAULT_AGGREGATES_LOCALE_TEXT,
  },
});

export const PENDING_HOSTS = /* @__PURE__ */ createLazyHosts(true);
export const LOST_HOSTS = /* @__PURE__ */ createLazyHosts(false);
export const LAZY_HOST_NAMES = /* @__PURE__ */ Object.keys(PENDING_HOSTS) as LazyHostName[];

// Excel のキーが届くまでの部品: Ctrl+D / Ctrl+R などを受け止めて、ブラウザの動き(ブックマーク・再読み込み)にしません(値は書かない)。
export const pendingExcelShortcuts: NonNullable<ReactGridFeatures['excelShortcuts']> = {
  createExcelShortcutCommands: createPendingExcelShortcutCommands,
};