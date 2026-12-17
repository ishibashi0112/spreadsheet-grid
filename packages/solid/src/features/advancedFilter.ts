// 追加(1.21.0): 詳細フィルター(enableAdvancedFilter)の機能です。中身は core の部品(engine/advancedFilterStage = 列フィルターの
//   後に「かつ」で掛ける段・engine/advancedFilterDraftStore = 組み立ての画面の下書きの置き場・logic/advancedFilterSummary = チップと
//   印刷の要約の文)と、ツールパネルの「フィルター」のタブの組み立ての画面(後から読む)。機能セットに無い構成では詳細フィルターは
//   効きません(列フィルターの機能 filteringFeature と、画面を出すツールパネルの機能 toolPanelFeature も要ります。React 版と同じ)。
import { createAdvancedFilterStage } from '@ishibashi0112/spreadsheet-grid-core/internal/engine/advancedFilterStage';
import { createAdvancedFilterDraftStore } from '@ishibashi0112/spreadsheet-grid-core/internal/engine/advancedFilterDraftStore';
import { describeAdvancedFilter } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/advancedFilterSummary';
import { DEFAULT_ADVANCED_FILTER_LOCALE_TEXT } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextOptionalFeatures';
import { AdvancedFilterSection } from '../view/AdvancedFilterSection';
import type { GridFeature, GridFeatureParts } from './types';

export const advancedFilterFeature = {
  createAdvancedFilterStage,
  createAdvancedFilterDraftStore,
  describeAdvancedFilter,
  AdvancedFilterSection,
  localeText: DEFAULT_ADVANCED_FILTER_LOCALE_TEXT,
} satisfies GridFeatureParts<'advancedFilter'> as unknown as GridFeature<'advancedFilter'>;