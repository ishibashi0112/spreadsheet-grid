// 追加(後から読む入口 2026-12-17 段 4): セル / 行のコンテキストメニュー(enableContextMenu)の機能のうち、シェルが決まった位置で
//   呼ぶ hook です(features/contextMenu.tsx から移した。中の hook の順番は前と同じ)。コントローラとメニューの部品は機能の
//   中身(impl)から受けます。全部入りと /lite は features/contextMenu.tsx の部品が中身を渡して呼び、入口 /lazy は中身なしの
//   部品(contextMenuHostFeature。右クリックの対象を解決しない = ブラウザ標準のメニューのまま)で始めて、enableContextMenu の
//   表になったら中身つきの部品へ差し替えます(同じ hook を同じ順番で呼ぶので表を作り直さない)。このモジュールは中身(core の
//   contextMenuController と logic/contextMenuTarget・contextMenuItems・メニューの部品・文言)を値として import しません。
import type { CellContextMenuPopover } from '../view/CellContextMenuPopover';
import { useCellContextMenuController, type CreateContextMenuController } from '../hooks/useCellContextMenuController';
import type { DEFAULT_CONTEXT_MENU_LOCALE_TEXT } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextOptionalFeatures';
import type { FeatureLocaleText } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeText';
import type { GridContextMenuItem, GridContextMenuParams } from '../model/gridTypes';
import type { CellContextMenuFeatureArgs, CellContextMenuFeatureResult, GridShellFeatures } from './types';

const EMPTY_CONTEXT_MENU_ITEMS: GridContextMenuItem[] = [];
type ContextMenuTexts = FeatureLocaleText<typeof DEFAULT_CONTEXT_MENU_LOCALE_TEXT>;

// 機能の中身(features/contextMenu.tsx の contextMenuImpl)。
export type ContextMenuImpl = {
  createContextMenuController: CreateContextMenuController;
  CellContextMenuPopover: typeof CellContextMenuPopover;
};

const renderNothing = () => null;

// 追加(バッチ②): セル/行の汎用コンテキストメニュー(完全カスタム)の controller です。
//             配置(右クリック座標)/ outside click / Escape / scroll close を管理します。
export const useCellContextMenuHost = <T extends object,>(
  { gridRootRef, localeTexts }: CellContextMenuFeatureArgs,
  impl: ContextMenuImpl | undefined,
): CellContextMenuFeatureResult<T> => {
  const {
    contextMenuState,
    contextMenuLayout,
    contextMenuRef,
    isContextMenuOpen,
    openContextMenu,
    closeContextMenu,
  } = useCellContextMenuController<T>({ gridRootRef }, impl?.createContextMenuController);
  return {
    isContextMenuOpen,
    openContextMenu,
    contextMenuState,
    contextMenuRef,
    contextMenuParams: contextMenuState?.params ?? null,
    closeContextMenu,
    // コンテキストメニュー popover の描画です(portal で body 直下へ出します)。
    //   closed 時はコンポーネント側が null を返すため、常時この 1 要素を tail に置きます。
    // 変更(後から読む入口 2026-12-17 段 4): 機能の中身が届くまでは何も描きません(メニューは開かない)。
    renderContextMenuPopover:
      impl === undefined
        ? renderNothing
        : (slots, themeClassName) => (
            <impl.CellContextMenuPopover
              slots={slots}
              themeClassName={themeClassName}
              isOpen={isContextMenuOpen}
              items={contextMenuState?.items ?? EMPTY_CONTEXT_MENU_ITEMS}
              layout={contextMenuLayout}
              popoverRef={contextMenuRef}
              onRequestClose={closeContextMenu}
              // 追加(2.4.0 / ポップアップの差し替え口の 2 回目): renderMenu の ctx.params / ctx.columnKey。
              params={(contextMenuState?.params ?? null) as GridContextMenuParams<object> | null}
              // 追加(1.2.0 / RV3-H2): メニューの読み上げの名前(セル / 行番号)。
              ariaLabel={
                contextMenuState?.params.target.type === 'rowHeader'
                  ? (localeTexts as ContextMenuTexts).contextMenuRow
                  : (localeTexts as ContextMenuTexts).contextMenuCell
              }
            />
          ),
  };
};

// 入口 /lazy の最初の部品(中身なし)。右クリックの対象を解決しない(null = 開かない。ブラウザ標準のメニュー)ので、メニューは
//   開きません。enableContextMenu の表になったら features/contextMenu の部品へ差し替えます。
export const contextMenuHostFeature: GridShellFeatures['contextMenu'] = {
  useCellContextMenu: <T extends object,>(args: CellContextMenuFeatureArgs) => useCellContextMenuHost<T>(args, undefined),
  buildBodyContextMenuParams: () => null,
  buildKeyboardContextMenuParams: () => null,
  resolveItemsToOpen: () => null,
  resolveSelectionMove: () => [],
};