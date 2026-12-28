// 変更(非依存化 ③-14): 本体は controllers/columnMenuController.ts(React 非依存)へ移設し、本 hook は
//   useController で最新 args を渡し、useSyncExternalStore で開閉状態と配置を購読する薄いアダプタです。
//   開いている列(openedMenuColumn)は純粋な検索なので useMemo で求めます。返り値の形は従来どおり。
import { useMemo, type RefObject } from 'react';
import type { GridColumn } from '../model/gridTypes';
import type {
  ColumnMenuController,
  ColumnMenuLayout,
  createColumnMenuController,
} from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/columnMenuController';
import { createPendingColumnMenu } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/pendingColumnMenu';
import { LATE_NULL_REF, useLateCommandQueue, useLateController, useLateSnapshot } from './useController';

export type { ColumnMenuLayout } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/columnMenuController';

export type UseColumnMenuControllerArgs<T extends object> = {
  visibleColumns: GridColumn<T>[];
  enableColumnMenu: boolean;
  gridRootRef: RefObject<HTMLDivElement | null>;
};

// 変更(/lazy の初回を軽くする 2026-12-28): コントローラを作る関数を引数で受けます(本 hook は core から型だけを読む)。全部入りと
//   /lite は機能の部品(features/columnMenu)が渡し、/lazy は中身が届くまで undefined です(その間に押された「開く」操作は控えて、
//   届いたら開く)。hook の数と順番は create の有無で変わりません。
export type CreateColumnMenuController = typeof createColumnMenuController;

const IDLE: ReturnType<ColumnMenuController<object>['getSnapshot']> = { columnKey: null, layout: null };
const getIdle = () => IDLE;

export const useColumnMenuController = <T extends object,>(
  args: UseColumnMenuControllerArgs<T>,
  create: CreateColumnMenuController | undefined,
) => {
  const controller = useLateController(create, (make) => make<T>(), args);
  const snapshot = useLateSnapshot(controller, getIdle);
  const queue = useLateCommandQueue(controller);
  const pending = useMemo(() => createPendingColumnMenu(queue), [queue]);
  const commands = controller ?? pending;
  const openedMenuColumnKey = snapshot.columnKey;
  const { visibleColumns } = args;
  const openedMenuColumn = useMemo(
    () =>
      openedMenuColumnKey
        ? (visibleColumns.find((column) => column.key === openedMenuColumnKey) ?? null)
        : null,
    [openedMenuColumnKey, visibleColumns],
  );
  const columnMenuLayout: ColumnMenuLayout | null = snapshot.layout;
  return {
    columnMenuLayout,
    columnMenuRef: controller?.panelRef ?? LATE_NULL_REF,
    isColumnMenuOpen: openedMenuColumnKey !== null,
    openedMenuColumnKey,
    openedMenuColumn,
    openColumnMenuFromButton: commands.openFromButton,
    openColumnMenuFromButtonClick: commands.openFromButtonClick,
    openColumnMenuFromContextMenu: commands.openFromContextMenu,
    openColumnMenuFromKeyboard: commands.openFromKeyboard,
    closeColumnMenu: commands.close,
  };
};

// 追加(差し込み式 段階 3): 列メニューの機能(features/columnMenu)が返す値の型に使います。
export type UseColumnMenuControllerResult<T extends object> = ReturnType<typeof useColumnMenuController<T>>;

export default useColumnMenuController;