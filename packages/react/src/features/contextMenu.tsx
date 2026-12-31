// 追加(差し込み式 段階 2): セル / 行のコンテキストメニュー(enableContextMenu + getContextMenuItems)の機能です。中身は
//   シェル(GridShell.tsx)にあった controller の接続と popover の描画、右クリックの対象(セル / 行番号)の解決をそのまま
//   移したもので、シェルは controller を元の位置で useCellContextMenu から受け取り、右クリックの委譲ハンドラ(シェル)は
//   対象の解決を buildBodyContextMenuParams に任せます。機能セットに無い構成では enableContextMenu を false として扱い
//   (createSpreadsheetGrid)、ブラウザ標準のメニューのままです。
// 変更(後から読む入口 2026-12-17 段 4): hook は features/contextMenuHost.tsx へ移し、ここは機能の中身(コントローラ・メニューの
//   部品・右クリックの対象の解決・文言)を渡す部品です。入口 /lazy は hook だけを最初から持ち、enableContextMenu の表になったら
//   この部品を読み込んで差し替えます(同じ hook を同じ順番で呼ぶので表を作り直さない)。
import { CellContextMenuPopover } from '../view/CellContextMenuPopover';
import { createContextMenuController } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/contextMenuController';
// 変更(1.3.0 / Solid 版の品質の段 2-9): params を作る処理は core(Solid 版と同じ処理)。
import {
  buildBodyContextMenuParams,
  buildKeyboardContextMenuParams,
  resolveContextMenuSelectionMove,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/contextMenuTarget';
// 追加(1.18.0): 開くときの項目(標準の項目の名前を項目へ広げる)。
import { resolveContextMenuItemsToOpen } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/contextMenuItems';
// 追加(1.2.0 / RV3-H2): メニューの読み上げの名前の既定(機能の localeText でシェルが埋める)。
import { DEFAULT_CONTEXT_MENU_LOCALE_TEXT } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextOptionalFeatures';
import { useCellContextMenuHost, type ContextMenuImpl } from './contextMenuHost';
import type { CellContextMenuFeatureArgs, GridFeature, GridFeatureParts } from './types';

const contextMenuImpl: ContextMenuImpl = {
  createContextMenuController,
  CellContextMenuPopover,
};

const useCellContextMenuFeature = <T extends object,>(args: CellContextMenuFeatureArgs) =>
  useCellContextMenuHost<T>(args, contextMenuImpl);

export const contextMenuFeature = {
  localeText: DEFAULT_CONTEXT_MENU_LOCALE_TEXT,
  useCellContextMenu: useCellContextMenuFeature,
  buildBodyContextMenuParams,
  buildKeyboardContextMenuParams,
  resolveItemsToOpen: resolveContextMenuItemsToOpen,
  // 追加(2.0.0): 範囲の外の右クリックで選択をそこへ移す。
  resolveSelectionMove: resolveContextMenuSelectionMove,
} satisfies GridFeatureParts<'contextMenu'> as unknown as GridFeature<'contextMenu'>;