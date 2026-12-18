// 追加(1.20.0): 行ごとの高さ(getRowHeight)の機能です。中身は core の部品だけ: 関数で決める行ごとの高さの表
//   (logic/rowHeights。縦のレイアウトが prefix-sum の行メトリクスを作り、論理全高が上限を超えたら縮めて写す)。
//   機能セットに無い構成では getRowHeight を効かせず、行の高さは rowHeight のままです。
import { createRowHeightsResolver } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/rowHeightsResolver';
import type { GridFeature, GridFeatureParts } from './types';

export const rowHeightsFeature = {
  createRowHeightsResolver,
} satisfies GridFeatureParts<'rowHeights'> as unknown as GridFeature<'rowHeights'>;