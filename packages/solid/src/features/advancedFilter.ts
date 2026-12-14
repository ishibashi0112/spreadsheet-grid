// 追加(1.21.0): 詳細フィルター(enableAdvancedFilter)の機能です。中身は core の部品(engine/advancedFilterStage = 列フィルターの
//   後に「かつ」で掛ける段)。機能セットに無い構成では詳細フィルターは効きません(列フィルターの機能 filteringFeature も要ります)。
import { createAdvancedFilterStage } from '@ishibashi0112/spreadsheet-grid-core/internal/engine/advancedFilterStage';
import type { GridFeature, GridFeatureParts } from './types';

export const advancedFilterFeature = {
  createAdvancedFilterStage,
} satisfies GridFeatureParts<'advancedFilter'> as unknown as GridFeature<'advancedFilter'>;