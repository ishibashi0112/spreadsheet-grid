// 追加(/lazy の基本の部品の後読み 2027-01-01): 入口 /lazy がシェルへ渡す基本の部品(baseParts)です。コピーと貼り付け・エディタの
//   画面は表を描いた後に読み、届く前の操作は控えて届いたら行います(core controllers/lateClipboardController と
//   controllers/editorWaitController)。
import {
  createLateClipboardController,
  type ClipboardPart,
} from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/lateClipboardController';
import { createLatePart } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/latePart';
import type { GridBaseParts } from './baseParts';
import { LateCellEditorLayer } from './editors/LateCellEditorLayer';
import { featureLoader } from './lazyFeatureLoader';

const clipboardLatePart = /* @__PURE__ */ createLatePart<ClipboardPart, 'clipboard'>(featureLoader, 'clipboard');

export const lazyBaseParts: GridBaseParts = {
  createClipboardController: <T extends object>() => createLateClipboardController<T>(clipboardLatePart),
  CellEditorLayer: LateCellEditorLayer,
};