// 追加(1.20.0): 行単位の編集(editMode: 'row')と行の検査(validateRow)の機能です。中身は core の部品(engine/rowEditController =
//   編集中の行の下書き・保存と取消・帯のキー・まとめて書く操作の行の検査)。機能セットに無い構成ではセル単位の編集のままで、
//   editMode: 'row' / validateRow は効きません。
import { createRowEditController } from '@ishibashi0112/spreadsheet-grid-core/internal/engine/rowEditController';
import type { GridFeature, GridFeatureParts } from './types';

export const rowEditFeature = {
  createRowEditController,
} satisfies GridFeatureParts<'rowEdit'> as unknown as GridFeature<'rowEdit'>;