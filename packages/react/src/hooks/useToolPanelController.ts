// 変更(非依存化 ③-15): 本体は controllers/toolPanelController.ts(React 非依存)へ移設し、本 hook は
//   useController で最新 args を渡し、useSyncExternalStore で要求タブ / 配置 / フラッシュ tick を購読する
//   薄いアダプタです。可用タブと実タブの解決は純関数を useMemo で呼びます。返り値の形は従来どおり。
import { useMemo, useSyncExternalStore, type RefObject } from 'react';
import type {
  createToolPanelController,
  ToolPanelLayout,
} from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/toolPanelController';
import {
  resolveActiveToolPanelTab,
  resolveAvailableToolPanelTabs,
  type ToolPanelTab,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/toolPanelTabs';
import { useLateController } from './useController';

export type { ToolPanelLayout, ToolPanelTab } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/toolPanelController';

export type UseToolPanelControllerArgs = {
  canUseFilterTab: boolean;
  canUseColumnsTab: boolean;
  canUseSortTab: boolean;
  gridRootRef: RefObject<HTMLDivElement | null>;
  alliedRef?: RefObject<HTMLDivElement | null>;
  suppressEscape?: boolean;
  onSuppressedEscape?: () => void;
  // 追加(1.21.0 / 詳細フィルター): 広いパネル(core の toolPanelController の wide)。
  wide?: boolean | undefined;
};

// 変更(/lazy の初回を軽くする 2026-12-28): コントローラを作る関数を引数で受けます(hooks/useColumnMenuController の説明を参照)。
//   届く前に開いた分の控えは features/lazyHosts が持ちます(/lazy だけ)。
export type CreateToolPanelController = typeof createToolPanelController;

export const useToolPanelController = (
  args: UseToolPanelControllerArgs,
  create: CreateToolPanelController,
) => {
  const controller = useLateController(create, (make) => make(), args);
  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const { canUseFilterTab, canUseColumnsTab, canUseSortTab } = args;
  const availableToolPanelTabs = useMemo(
    () => resolveAvailableToolPanelTabs({ canUseFilterTab, canUseColumnsTab, canUseSortTab }),
    [canUseFilterTab, canUseColumnsTab, canUseSortTab],
  );
  const activeToolPanelTab: ToolPanelTab | null = resolveActiveToolPanelTab(
    snapshot.requestedTab,
    availableToolPanelTabs,
  );
  const toolPanelLayout: ToolPanelLayout | null = snapshot.layout;
  return {
    activeToolPanelTab,
    availableToolPanelTabs,
    toolPanelLayout,
    toolPanelFlashTick: snapshot.flashTick,
    toolPanelRef: controller.panelRef,
    openToolPanel: controller.open,
    closeToolPanel: controller.close,
    moveToolPanel: controller.move,
  };
};

// 追加(差し込み式 段階 3): ツールパネルの機能(features/toolPanel)が返す値の型に使います。
export type UseToolPanelControllerResult = ReturnType<typeof useToolPanelController>;

export default useToolPanelController;