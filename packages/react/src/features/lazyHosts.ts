// 追加(/lazy の初回を軽くする 2026-12-28): 書かなくても効く機能のうち、シェルが決まった位置で hook を呼ぶ 6 つの器です(中身は
//   features/<名前> を後から読む)。中身つきの部品と同じ hook を同じ順番で呼ぶので、届いたら表を作り直さずに差し替えられます。
//   - 届くまで(pending): ボタンや掴み手の場所は最初から出します(届いたときに見出しがずれないように)。列メニュー・フィルターの画面・
//     ツールパネルは、押したら控えて届いたら開きます。
//   - 読めなかったとき(lost): /lite で外したときと同じに、入口を出しません(hook は同じだけ呼ぶ)。
//   - 押した操作の控え(withLateCommands)はここだけで足します。全部入りと /lite の JS に入れないためで、/lazy は届いた部品も
//     wrapLateFeature で同じ形に包みます(hook の数と順番を届く前と同じにし、届いた描画で控えを行う)。
//   ※ ここから core のコントローラなどの中身を import すると /lazy の最初の JS に入るので、型と小さな部品だけを読みます。
import { useEffect, useState } from 'react';
import {
  createLateCommandQueue,
  type LateCommandQueue,
} from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/lateCommandQueue';
import { createPendingColumnMenu } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/pendingColumnMenu';
import { createInertDateRolloverStore } from '@ishibashi0112/spreadsheet-grid-core/internal/engine/features';
import { createPendingExcelShortcutCommands } from '@ishibashi0112/spreadsheet-grid-core/internal/engine/pendingExcelShortcutCommands';
import {
  DEFAULT_AGGREGATES_LOCALE_TEXT,
  DEFAULT_COLUMN_MENU_LOCALE_TEXT,
  DEFAULT_FILTERING_LOCALE_TEXT,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextFeatures';
import { useColumnAutosizeRunner } from '../hooks/useColumnAutosizeRunner';
import { useColumnMenuController } from '../hooks/useColumnMenuController';
import { useIsomorphicLayoutEffect } from '../hooks/useController';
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
import {
  createIdleColumnAutosize,
  createIdleColumnDrag,
  createIdleColumnMenu,
  createIdleToolPanel,
  IDLE_AGGREGATES,
  IDLE_FILTERING,
} from './lazyIdleParts';
import type { GridShellFeatures, ReactGridFeatures } from './types';

type LazyHosts = Pick<
  GridShellFeatures,
  'filtering' | 'columnMenu' | 'toolPanel' | 'columnAutosize' | 'columnReorder' | 'selectionAggregates'
>;
export type LazyHostName = keyof LazyHosts;

const renderNothing = () => null;

type HostState = 'pending' | 'arrived' | 'lost';

// 機能の hook の後ろに、押した操作の控えを足します。届くまでは createPending の操作で上書きし、届いた描画のレイアウト effect
//   (コントローラの update の後)で控えを行います。
const withLateCommands = <Args, Result extends object>(
  useInner: (args: Args) => Result,
  state: HostState,
  createPending: (queue: LateCommandQueue<Result>) => Partial<Result>,
) =>
  function useWithLateCommands(args: Args): Result {
    const result = useInner(args);
    const [{ queue, pending }] = useState(() => {
      const created = createLateCommandQueue<Result>();
      return { queue: created, pending: createPending(created) };
    });
    useIsomorphicLayoutEffect(() => {
      if (state === 'arrived') {
        queue.flush(result);
      }
    });
    useEffect(() => queue.clear, [queue]);
    return state === 'pending' ? { ...result, ...pending } : result;
  };

// 控えを足す 4 つの hook です(部品の型の T は、この中では使わない)。
type AnyHook<H> = H extends (args: infer Args) => infer Result ? (args: Args) => Result : never;
type ColumnMenuHook = AnyHook<LazyHosts['columnMenu']['useColumnMenu']>;
const lateColumnMenu = (useInner: ColumnMenuHook, state: HostState) =>
  withLateCommands(useInner, state, (queue) => {
    const menu = createPendingColumnMenu({
      push: (run) =>
        queue.push((late) =>
          run({
            openFromButton: late.openColumnMenuFromButton,
            openFromButtonClick: late.openColumnMenuFromButtonClick,
            openFromContextMenu: late.openColumnMenuFromContextMenu,
            openFromKeyboard: late.openColumnMenuFromKeyboard,
            close: late.closeColumnMenu,
          }),
        ),
      clear: queue.clear,
    });
    return {
      openColumnMenuFromButton: menu.openFromButton,
      openColumnMenuFromButtonClick: menu.openFromButtonClick,
      openColumnMenuFromContextMenu: menu.openFromContextMenu,
      openColumnMenuFromKeyboard: menu.openFromKeyboard,
      closeColumnMenu: menu.close,
    };
  }) as LazyHosts['columnMenu']['useColumnMenu'];
const lateToolPanel = (useInner: LazyHosts['toolPanel']['useToolPanel'], state: HostState) =>
  withLateCommands(useInner, state, (queue) => ({
    openToolPanel: (tab) => queue.push((late) => late.openToolPanel(tab)),
    closeToolPanel: queue.clear,
  }));
const lateFilterPopover = (useInner: AnyHook<LazyHosts['filtering']['useFilterPopover']>, state: HostState) =>
  withLateCommands(useInner, state, (queue) => ({
    openColumnFilterPopover: (column) => queue.push((late) => late.openColumnFilterPopover(column)),
    closeColumnFilterPopover: queue.clear,
  })) as LazyHosts['filtering']['useFilterPopover'];
const lateColumnAutosize = (useInner: AnyHook<LazyHosts['columnAutosize']['useColumnAutosize']>, state: HostState) =>
  withLateCommands(useInner, state, (queue) => ({
    runAutosize: (columns) => {
      queue.push((late) => void late.runAutosize(columns), true);
      return Promise.resolve();
    },
  })) as LazyHosts['columnAutosize']['useColumnAutosize'];

// 届いた部品を、控えを行う形に包みます(部品 1 つにつき 1 回。前と同じ部品には同じオブジェクトを返す = エンジンの部品を作り直さない)。
const wrapped = /* @__PURE__ */ new Map<string, unknown>();
export const wrapLateFeature = (name: string, part: unknown): unknown => {
  const parts = part as LazyHosts[LazyHostName];
  let result = wrapped.get(name);
  if (result === undefined) {
    if (name === 'columnMenu') {
      const menu = parts as LazyHosts['columnMenu'];
      result = { ...menu, useColumnMenu: lateColumnMenu(menu.useColumnMenu, 'arrived') };
    } else if (name === 'toolPanel') {
      const panel = parts as LazyHosts['toolPanel'];
      result = { ...panel, useToolPanel: lateToolPanel(panel.useToolPanel, 'arrived') };
    } else if (name === 'filtering') {
      const filtering = parts as LazyHosts['filtering'];
      result = { ...filtering, useFilterPopover: lateFilterPopover(filtering.useFilterPopover, 'arrived') };
    } else if (name === 'columnAutosize') {
      const autosize = parts as LazyHosts['columnAutosize'];
      result = { ...autosize, useColumnAutosize: lateColumnAutosize(autosize.useColumnAutosize, 'arrived') };
    } else {
      result = part;
    }
    wrapped.set(name, result);
  }
  return result;
};

const createLazyHosts = (available: boolean, state: HostState): LazyHosts => ({
  filtering: {
    createColumnFilterStage: () => (_rows, order) => order,
    createDateRolloverStore: createInertDateRolloverStore,
    useFilterOrder: (args) => ({ ...useFilterOrderHost(args, IDLE_FILTERING), available }),
    useFilterPopover: lateFilterPopover((args) => useFilterPopoverHost(args, IDLE_FILTERING), state),
    useFilterPopoverViews: useFilterPopoverViewsHost,
    useFilterPopoverContent: renderNothing,
    useFilterManagement: (args) => useFilterManagementHost(args, IDLE_FILTERING),
    FilterChipBar: renderNothing,
    localeText: DEFAULT_FILTERING_LOCALE_TEXT,
  },
  columnMenu: {
    useColumnMenu: lateColumnMenu((args) => ({ ...useColumnMenuController(args, createIdleColumnMenu), available }), state),
    ColumnMenuPopover: renderNothing,
    localeText: DEFAULT_COLUMN_MENU_LOCALE_TEXT,
  },
  toolPanel: {
    useToolPanel: lateToolPanel((args) => ({ ...useToolPanelController(args, createIdleToolPanel), available }), state),
    useToolPanelViews: (options) => useLazyModule(toolPanelModule, options),
  },
  columnAutosize: {
    useColumnAutosize: lateColumnAutosize((args) => ({ ...useColumnAutosizeRunner(args, createIdleColumnAutosize), available }), state),
  },
  columnReorder: {
    useColumnReorder: (args) => {
      const result = useColumnReorderHost(args, createIdleColumnDrag);
      return available
        ? result
        : { ...result, onColumnDragHandlePointerDown: undefined, onColumnGroupDragHandlePointerDown: undefined };
    },
  },
  selectionAggregates: {
    useSelectionAggregates: (args) => useSelectionAggregates(args, IDLE_AGGREGATES),
    SelectionAggregates: renderNothing,
    localeText: DEFAULT_AGGREGATES_LOCALE_TEXT,
  },
});

export const PENDING_HOSTS = /* @__PURE__ */ createLazyHosts(true, 'pending');
export const LOST_HOSTS = /* @__PURE__ */ createLazyHosts(false, 'lost');
export const LAZY_HOST_NAMES = /* @__PURE__ */ Object.keys(PENDING_HOSTS) as LazyHostName[];

// Excel のキーが届くまでの部品: Ctrl+D / Ctrl+R などを受け止めて、ブラウザの動き(ブックマーク・再読み込み)にしません(値は書かない)。
export const pendingExcelShortcuts: NonNullable<ReactGridFeatures['excelShortcuts']> = {
  createExcelShortcutCommands: createPendingExcelShortcutCommands,
};