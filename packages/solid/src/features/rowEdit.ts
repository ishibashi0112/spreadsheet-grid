// 追加(1.20.0): 行単位の編集(editMode: 'row')と行の検査(validateRow)の機能です(React 版の features/rowEdit.ts と同じ)。中身は
//   core の部品(engine/rowEditController = 編集中の行の下書き・保存と取消・帯のキー・まとめて書く操作の行の検査)と、保存 / 取消の帯
//   (view/GridRowEditStrip)・帯と案内の文言の既定。機能セットに無い構成ではセル単位の編集のままで、editMode: 'row' / validateRow は
//   効きません。
import { createRowEditController } from '@ishibashi0112/spreadsheet-grid-core/internal/engine/rowEditController';
import { DEFAULT_ROW_EDIT_LOCALE_TEXT } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextOptionalFeatures';
import { GridRowEditStrip } from '../view/GridRowEditStrip';
import type { GridFeature, GridFeatureParts } from './types';

export const rowEditFeature = {
  createRowEditController,
  RowEditStrip: GridRowEditStrip,
  localeText: DEFAULT_ROW_EDIT_LOCALE_TEXT,
} satisfies GridFeatureParts<'rowEdit'> as unknown as GridFeature<'rowEdit'>;