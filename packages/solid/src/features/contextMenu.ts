// セル / 行番号の右クリックメニュー(enableContextMenu + getContextMenuItems)の機能です。中身は core の
//   controllers/contextMenuController の接続(primitives/contextMenu)と、ポップアップの部品(view/CellContextMenuPopover)、
//   右クリックの対象(セル / 行番号)の解決です。右クリックの委譲のハンドラはシェルに置き、対象の解決をここへ任せます(React 版と
//   同じ)。機能セットに無い構成では enableContextMenu を false として扱い(createSpreadsheetGrid)、ブラウザの標準のメニューのまま。
//   - 対象の解決(buildBodyContextMenuParams / buildKeyboardContextMenuParams)は core の logic/contextMenuTarget(React 版と同じ処理。
//     1.3.0 / 段 2-9 で寄せた)。
import {
  buildBodyContextMenuParams,
  buildKeyboardContextMenuParams,
  resolveContextMenuSelectionMove,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/contextMenuTarget';
import { resolveContextMenuItemsToOpen } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/contextMenuItems';
import { DEFAULT_CONTEXT_MENU_LOCALE_TEXT } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextOptionalFeatures';
import { createCellContextMenu } from '../primitives/contextMenu';
import { CellContextMenuPopover } from '../view/CellContextMenuPopover';
import type { GridFeature, GridFeatureParts } from './types';

export const contextMenuFeature = {
  // メニューの読み上げの名前の既定(シェルが本体の既定に重ねる)。
  localeText: DEFAULT_CONTEXT_MENU_LOCALE_TEXT,
  createCellContextMenu,
  CellContextMenuPopover,
  buildBodyContextMenuParams,
  buildKeyboardContextMenuParams,
  // 追加(1.18.0): 開くときの項目(標準の項目の名前は項目へ広げる。機能なしの構成の初期 JS に入れない。React 版と同じ)。
  resolveItemsToOpen: resolveContextMenuItemsToOpen,
  // 追加(2.0.0): 範囲の外の右クリックで選択をそこへ移す(React 版と同じ)。
  resolveSelectionMove: resolveContextMenuSelectionMove,
} satisfies GridFeatureParts<'contextMenu'> as unknown as GridFeature<'contextMenu'>;