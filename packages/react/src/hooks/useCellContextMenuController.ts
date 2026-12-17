// 変更(非依存化 ③-13): 本体は controllers/contextMenuController.ts(React 非依存)へ移設し、本 hook は
//   useController で gridRootRef を渡し、useSyncExternalStore で開閉状態と配置を購読する薄いアダプタです。
//   返り値の形(contextMenuState / contextMenuLayout / contextMenuRef / isContextMenuOpen / open / close)は
//   従来どおり。
// 変更(後から読む入口 2026-12-17 段 4): コントローラを作る関数は引数で受けます(入口 /lazy では機能のチャンクが届くまで
//   undefined = 閉じたまま。届いたら作る。useLateController)。このモジュールはコントローラの本体を import しません。
import { useSyncExternalStore, type RefObject } from 'react';
import type {
  CellContextMenuLayout,
  ContextMenuController,
  ContextMenuSnapshot,
} from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/contextMenuController';
import { useLateController } from './useController';

export type { CellContextMenuLayout } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/contextMenuController';

type UseCellContextMenuControllerArgs = {
  gridRootRef: RefObject<HTMLDivElement | null>;
};

export type CreateContextMenuController = <T extends object>() => ContextMenuController<T>;

const CLOSED: ContextMenuSnapshot<object> = { state: null, layout: null };
const getClosed = () => CLOSED;
const subscribeNothing = (): (() => void) => () => {};
const noop = (): void => {};
const NO_PANEL: { current: HTMLDivElement | null } = { current: null };

export const useCellContextMenuController = <T extends object,>(
  { gridRootRef }: UseCellContextMenuControllerArgs,
  create: CreateContextMenuController | undefined,
) => {
  const controller = useLateController(create, (factory) => factory<T>(), {
    gridRootRef,
  });
  const snapshot = useSyncExternalStore(
    controller?.subscribe ?? subscribeNothing,
    controller?.getSnapshot ?? (getClosed as unknown as () => ContextMenuSnapshot<T>),
    controller?.getSnapshot ?? (getClosed as unknown as () => ContextMenuSnapshot<T>),
  );
  const layout: CellContextMenuLayout | null = snapshot.layout;
  return {
    contextMenuState: snapshot.state,
    contextMenuLayout: layout,
    contextMenuRef: controller?.panelRef ?? NO_PANEL,
    isContextMenuOpen: snapshot.state !== null,
    openContextMenu: controller?.open ?? noop,
    closeContextMenu: controller?.close ?? noop,
  };
};

export default useCellContextMenuController;