// 列見出しのドラッグによる列の並べ替え(onColumnsChange があるときの見出しの grip / ドロップの縦線 / live 方式の
//   columnDragMotion)の機能です。中身は core の controllers/columnHeaderDragController の接続です(React 版と同じ)。機能セットに
//   無い構成では grip も縦線も出しません(onColumnsChange が無いときと同じ見出し。React 版の代役と同じ)。
import { DEFAULT_COLUMN_REORDER_LOCALE_TEXT } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextFeatures';
import { createColumnReorder } from '../primitives/columnReorder';
import type { GridFeature, GridFeatureParts } from './types';

export const columnReorderFeature = {
  createColumnReorder,
  localeText: DEFAULT_COLUMN_REORDER_LOCALE_TEXT,
} satisfies GridFeatureParts<'columnReorder'> as unknown as GridFeature<'columnReorder'>;