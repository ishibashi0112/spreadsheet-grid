// 分離(/lazy の初回を軽くする 2026-12-28): ツールパネルのタブの決め方です。controllers/toolPanelController から分けました
//   (/lazy ではコントローラを後から読み、タブの決め方だけを最初の JS に置くため)。
export type ToolPanelTab = 'filter' | 'columns' | 'sort';

export type ToolPanelTabFlags = {
  canUseFilterTab: boolean;
  canUseColumnsTab: boolean;
  canUseSortTab: boolean;
};

const TAB_ORDER: ToolPanelTab[] = ['filter', 'columns', 'sort'];

// 表示順どおりの可用タブ。
export const resolveAvailableToolPanelTabs = (
  args: ToolPanelTabFlags,
): ToolPanelTab[] => {
  const flags: Record<ToolPanelTab, boolean> = {
    filter: args.canUseFilterTab,
    columns: args.canUseColumnsTab,
    sort: args.canUseSortTab,
  };
  return TAB_ORDER.filter((tab) => flags[tab]);
};

// 要求タブ → 実際に表示するタブ(null = 閉)。
export const resolveActiveToolPanelTab = (
  requestedTab: ToolPanelTab | null,
  availableTabs: ToolPanelTab[],
): ToolPanelTab | null =>
  requestedTab === null
    ? null
    : availableTabs.includes(requestedTab)
      ? requestedTab
      : (availableTabs[0] ?? null);