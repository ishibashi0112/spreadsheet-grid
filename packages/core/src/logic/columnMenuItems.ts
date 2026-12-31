// 追加(2.4.0 / ポップアップの差し替え口の 2 回目): 列メニューの項目を作ります(React 非依存。React 版・Solid 版の
//   ColumnMenuPopover が使う)。出す項目・並び・区切り・押せるか・選ばれているか・押したときの動きをここで決め、内製の中身はこの
//   項目を順に描き(見た目と動きは前と同じ)、renderMenu の ctx.items と renderMenuItem へも同じ項目を渡します。
//   出す条件(前は部品の中に書いていた):
//   - 列のグループの開閉: 開閉できるグループに入っている列だけ(項目の後に区切り)。
//   - フィルター…: この列で列フィルターを使えるとき(後に区切り)。
//   - 昇順 / 降順で並び替え: 並べ替えを使えるとき。並び替えを管理…: その上でツールパネルの機能があるとき。
//   - フィルターを管理…: 列フィルターを使えてツールパネルの機能があるとき。並べ替えかこれのどちらかがあれば後に区切り。
//   - この列でグループ化 / グループ化を外す: シェルが決めて渡したときだけ(どちらかがあれば後に区切り)。
//   - 列の固定(小メニュー: 固定しない / 左に固定 / 右に固定): いつも。固定を変えられない表(onColumnsChange が無い)では
//     小メニューの項目は押せない形で、理由を hint に。
//   - 左へ移動 / 右へ移動(2.12.0): 列の並べ替えの機能があるとき(その先へ動かせなければ押せない形)。列のグループに入って
//     いる列では、動かせるグループごとの「(グループ)を左へ移動」「…右へ移動」も(どちらへも動かせないグループは出さない)。
//   - 列の幅…(2.12.0): いつも。選ぶとメニューの中身が幅を打つ欄に替わる(閉じるのはその欄)。
//   - この列の幅を自動調整 / すべての列の幅を自動調整: 幅の自動調整の機能があるとき(2 つ一緒)。
//   - 列の表示: ツールパネルの機能があるとき。列のリセット: いつも(onColumnsChange が無ければ押せない形)。
import type { GridColumnPinned, GridMenuActionItem, GridMenuItem, GridSortDirection } from '../model/gridTypes.unbound';
import type { ColumnStepDirection } from './columnStepMove';
import { formatLocaleText, type FeatureLocaleText } from './localeText';
import { formatMoveShortcut } from './moveShortcuts';
import type { DEFAULT_COLUMN_MENU_LOCALE_TEXT } from './localeTextFeatures';

export type ColumnMenuItemTexts = FeatureLocaleText<typeof DEFAULT_COLUMN_MENU_LOCALE_TEXT>;

export type ColumnMenuGroupToggle = { key: string; label: string; open: boolean };

// 1 つ隣へ動かす項目。groupKey があればそのグループごと。
export type ColumnMenuMove = {
  groupKey?: string | undefined;
  groupTitle?: string | undefined;
  canMoveLeft: boolean;
  canMoveRight: boolean;
};

export type ColumnMenuItemsInput = {
  texts: ColumnMenuItemTexts;
  columnKey: string;
  columnGroupToggles?: readonly ColumnMenuGroupToggle[] | undefined;
  onToggleColumnGroup?: ((groupKey: string, open: boolean) => void) | undefined;
  canFilter: boolean;
  onOpenFilter: () => void;
  canSort: boolean;
  sortDirection: GridSortDirection;
  onSortChange: (direction: Exclude<GridSortDirection, null>) => void;
  onOpenSortManager?: (() => void) | undefined;
  canManageFilters: boolean;
  onOpenFilterManager?: (() => void) | undefined;
  onGroupByColumn?: (() => void) | undefined;
  onUngroup?: (() => void) | undefined;
  pinned: GridColumnPinned | undefined;
  canChangePinned: boolean;
  onPinnedChange: (columnKey: string, pinned: GridColumnPinned | undefined) => void;
  // 追加(2.12.0 / アクセシビリティ): 引かずに動かす項目(先頭がこの列、続きが入っているグループ。外側から)と、そのキーの表示。
  columnMoves?: readonly ColumnMenuMove[] | undefined;
  onMoveColumn?: ((direction: ColumnStepDirection, groupKey?: string | undefined) => void) | undefined;
  isMac?: boolean | undefined;
  onOpenColumnWidth?: (() => void) | undefined;
  onAutosizeColumn?: ((columnKey: string) => void) | undefined;
  onAutosizeAllColumns?: (() => void) | undefined;
  onOpenColumnChooser?: (() => void) | undefined;
  canResetColumns: boolean;
  onResetColumns: () => void;
};

type ActionInit = Omit<GridMenuActionItem, 'kind' | 'disabled' | 'danger' | 'select'> & {
  disabled?: boolean | undefined;
  run: () => void;
};

const action = ({ disabled = false, run, ...rest }: ActionInit): GridMenuActionItem => ({
  kind: 'action',
  ...rest,
  disabled,
  danger: false,
  select: () => {
    if (!disabled) {
      run();
    }
  },
});

const separator = (id: string): GridMenuItem => ({ kind: 'separator', id });

// 列の固定の小メニューの項目の並び(AG Grid の Pin Column と同じ: 固定しない / 左に固定 / 右に固定)。
const PIN_ITEMS = [
  { name: 'pinNone', value: undefined, text: 'menuPinNone' },
  { name: 'pinLeft', value: 'left', text: 'menuPinLeft' },
  { name: 'pinRight', value: 'right', text: 'menuPinRight' },
] as const;

export const buildColumnMenuItems = (input: ColumnMenuItemsInput): GridMenuItem[] => {
  const { texts, columnKey } = input;
  const items: GridMenuItem[] = [];
  const toggles = input.onToggleColumnGroup !== undefined ? (input.columnGroupToggles ?? []) : [];
  if (toggles.length > 0 && input.onToggleColumnGroup !== undefined) {
    const onToggle = input.onToggleColumnGroup;
    for (const toggle of toggles) {
      items.push(
        action({ id: `columnGroup:${toggle.key}`, name: 'columnGroup', label: toggle.label, run: () => onToggle(toggle.key, !toggle.open) }),
      );
    }
    items.push(separator('separator-columnGroup'));
  }
  if (input.canFilter) {
    items.push(action({ id: 'filter', name: 'filter', label: texts.menuFilter, run: input.onOpenFilter }));
    items.push(separator('separator-filter'));
  }
  if (input.canSort) {
    items.push(
      action({
        id: 'sortAscending',
        name: 'sortAscending',
        label: texts.menuSortAscending,
        checked: input.sortDirection === 'asc',
        run: () => input.onSortChange('asc'),
      }),
      action({
        id: 'sortDescending',
        name: 'sortDescending',
        label: texts.menuSortDescending,
        checked: input.sortDirection === 'desc',
        run: () => input.onSortChange('desc'),
      }),
    );
    if (input.onOpenSortManager !== undefined) {
      items.push(action({ id: 'manageSort', name: 'manageSort', label: texts.menuManageSort, run: input.onOpenSortManager }));
    }
  }
  const manageFilters = input.canManageFilters && input.onOpenFilterManager !== undefined;
  if (manageFilters && input.onOpenFilterManager !== undefined) {
    items.push(action({ id: 'manageFilters', name: 'manageFilters', label: texts.menuManageFilters, run: input.onOpenFilterManager }));
  }
  if (input.canSort || manageFilters) {
    items.push(separator('separator-sort'));
  }
  if (input.onGroupByColumn !== undefined) {
    items.push(action({ id: 'groupBy', name: 'groupBy', label: texts.menuGroupBy, run: input.onGroupByColumn }));
  }
  if (input.onUngroup !== undefined) {
    items.push(action({ id: 'ungroup', name: 'ungroup', label: texts.menuUngroup, run: input.onUngroup }));
  }
  if (input.onGroupByColumn !== undefined || input.onUngroup !== undefined) {
    items.push(separator('separator-grouping'));
  }
  const pinHint = input.canChangePinned ? undefined : texts.menuPinUnavailable;
  items.push({
    kind: 'submenu',
    id: 'pin',
    name: 'pin',
    label: texts.menuPin,
    items: PIN_ITEMS.map((pin) =>
      action({
        id: pin.name,
        name: pin.name,
        label: texts[pin.text],
        checked: input.pinned === pin.value,
        disabled: !input.canChangePinned,
        ...(pinHint !== undefined ? { hint: pinHint } : null),
        run: () => input.onPinnedChange(columnKey, pin.value),
      }),
    ),
    ...(pinHint !== undefined ? { hint: pinHint } : null),
  });
  const { onMoveColumn } = input;
  if (onMoveColumn !== undefined) {
    for (const { groupKey, groupTitle, canMoveLeft, canMoveRight } of input.columnMoves ?? []) {
      if (groupKey !== undefined && !canMoveLeft && !canMoveRight) {
        continue;
      }
      const group = { group: groupTitle ?? groupKey ?? '' };
      const isColumn = groupKey === undefined;
      const suffix = isColumn ? '' : `:${groupKey}`;
      items.push(
        action({
          id: `moveLeft${suffix}`,
          name: isColumn ? 'moveLeft' : 'moveGroupLeft',
          label: isColumn ? texts.menuMoveLeft : formatLocaleText(texts.menuMoveGroupLeft, group),
          ...(isColumn ? { shortcut: formatMoveShortcut('left', input.isMac === true) } : null),
          disabled: !canMoveLeft,
          run: () => onMoveColumn('left', groupKey),
        }),
        action({
          id: `moveRight${suffix}`,
          name: isColumn ? 'moveRight' : 'moveGroupRight',
          label: isColumn ? texts.menuMoveRight : formatLocaleText(texts.menuMoveGroupRight, group),
          ...(isColumn ? { shortcut: formatMoveShortcut('right', input.isMac === true) } : null),
          disabled: !canMoveRight,
          run: () => onMoveColumn('right', groupKey),
        }),
      );
    }
  }
  if (input.onOpenColumnWidth !== undefined) {
    items.push(action({ id: 'columnWidth', name: 'columnWidth', label: texts.menuColumnWidth, run: input.onOpenColumnWidth }));
  }
  if (input.onAutosizeColumn !== undefined && input.onAutosizeAllColumns !== undefined) {
    const onAutosizeColumn = input.onAutosizeColumn;
    items.push(
      action({ id: 'autosize', name: 'autosize', label: texts.menuAutosize, run: () => onAutosizeColumn(columnKey) }),
      action({ id: 'autosizeAll', name: 'autosizeAll', label: texts.menuAutosizeAll, run: input.onAutosizeAllColumns }),
    );
  }
  if (input.onOpenColumnChooser !== undefined) {
    items.push(action({ id: 'columns', name: 'columns', label: texts.menuColumns, run: input.onOpenColumnChooser }));
  }
  items.push(
    action({
      id: 'resetColumns',
      name: 'resetColumns',
      label: texts.menuResetColumns,
      disabled: !input.canResetColumns,
      hint: input.canResetColumns ? texts.resetColumnsHint : texts.menuResetUnavailable,
      run: input.onResetColumns,
    }),
  );
  return items;
};