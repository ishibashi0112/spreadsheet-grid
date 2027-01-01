// 追加(/lazy の基本の部品の後読み 2027-01-01): どの表でも使う基本の部品のうち、表を描いた後でよいもの(コピーと貼り付け・
//   エディタの画面)です。シェル(SpreadsheetGrid.tsx の GridShell)は直接 import せず、入口から受け取ります。
//   全部入りと createSpreadsheetGrid はこのファイルの中身を最初から持ち、/lazy だけが後から読む版(lazyBaseParts)を渡します。
import {
  createClipboardController,
  type ClipboardController,
} from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/clipboardController';
import { CellEditorLayer } from './editors/CellEditorLayer';

export type GridBaseParts = {
  createClipboardController: <T extends object>() => ClipboardController<T>;
  CellEditorLayer: typeof CellEditorLayer;
};

export const staticBaseParts: GridBaseParts = { createClipboardController, CellEditorLayer };