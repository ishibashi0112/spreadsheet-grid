// 追加(/lazy の初回を軽くする 2026-12-28): 書かなくても効く機能の中身が届くまで、器の hook(features/filteringHost・hooks/use〜)に
//   渡す「何もしない部品」です。器の hook の側に「まだ届いていない」分岐を持たせると、全部入りと /lite の JS にも入るので、
//   ここ(/lazy だけが読む)に置きます。
import { createValueStore } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/valueStore';
import { holdColumnGrip } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/lateCommandQueue';
import type { CreateColumnAutosizeRunner } from '../hooks/useColumnAutosizeRunner';
import type { CreateColumnHeaderDragController } from '../hooks/useColumnHeaderDragController';
import type { CreateColumnMenuController } from '../hooks/useColumnMenuController';
import type { SelectionAggregatesParts } from '../hooks/useSelectionAggregates';
import type { CreateToolPanelController } from '../hooks/useToolPanelController';
import type { FilteringParts } from './filteringHost';

const noop = () => undefined;
const nothing = () => null;
const idle = { update: noop, dispose: noop };
const createIdleStore = <S,>(snapshot: S) => ({ ...idle, ...createValueStore<S>(snapshot) });

// 計算の hook の状態です(中身は下の selectResult が読まない)。
const IDLE_SNAPSHOT = { result: null } as never;

export const createIdleColumnMenu: CreateColumnMenuController = () => ({
  ...createIdleStore({ columnKey: null, layout: null }),
  panelRef: { current: null },
  openFromButton: noop,
  openFromButtonClick: noop,
  openFromContextMenu: noop,
  openFromKeyboard: noop,
  openWidth: noop,
  close: noop,
});

export const createIdleToolPanel: CreateToolPanelController = () => ({
  ...createIdleStore({ requestedTab: null, layout: null, flashTick: 0 }),
  panelRef: { current: null },
  open: noop,
  close: noop,
  move: noop,
});

export const createIdleColumnAutosize: CreateColumnAutosizeRunner = () => ({
  ...createIdleStore(false),
  runAutosize: () => Promise.resolve(),
});

export const createIdleColumnDrag: CreateColumnHeaderDragController = () => ({
  ...idle,
  onColumnDragHandlePointerDown: (_column, event) => holdColumnGrip(event),
  onColumnGroupDragHandlePointerDown: (_group, _pane, event) => holdColumnGrip(event),
  moveColumnStep: () => null,
  applyReorderSettle: noop,
});

export const IDLE_AGGREGATES: SelectionAggregatesParts = {
  createRunner: () => createIdleStore(IDLE_SNAPSHOT),
  createTargetStabilizer: () => nothing,
  resolveTarget: nothing,
  resolveSync: nothing,
  selectResult: nothing,
};

export const IDLE_FILTERING: FilteringParts = {
  createRunner: () => createIdleStore(IDLE_SNAPSHOT),
  resolveSync: nothing,
  selectResult: (_sync, _snapshot, key) => ({ order: key.baseOrder, status: 'idle', progress: 1 }),
  createPopover: () => ({
    ...createIdleStore({ state: null, layout: null }),
    panelRef: { current: null },
    textInputRef: { current: null },
    selectRef: { current: null },
    open: noop,
    close: noop,
    updateDraft: noop,
    updateNumberDraft: noop,
    updateTextDraft: noop,
    updateDateDraft: noop,
    updateSecondDraft: noop,
    patchDrafts: noop,
    updateCustomDraft: noop,
  }),
  resolveOpenedColumn: nothing,
  toGlobalFilterColumns: (columns) => columns,
  usesRelativeDate: () => false,
  resolveRelativeDateKey: () => '',
  createAutoTypeResolver: () => () => 'text',
  resolveConditions: () => 1,
  warnIgnoredItems: noop,
  buildEntries: () => [],
  buildAddableColumns: () => [],
  jump: noop,
};